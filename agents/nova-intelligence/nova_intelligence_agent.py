#!/usr/bin/env python3
"""NOVA local endpoint agent. Sends limited host telemetry; never uploads file contents."""
from __future__ import annotations
import argparse, getpass, hashlib, json, os, platform, shutil, subprocess, sys, time, urllib.error, urllib.request, uuid
from pathlib import Path
try:
    import psutil
except ImportError:
    psutil = None

API_DEFAULT = "https://api.novacode.win"
STATE = Path.home() / ".nova-intelligence" / "device.json"
def request(api, path, method="GET", data=None, token=None):
    body = json.dumps(data).encode() if data is not None else None
    headers = {"Accept":"application/json", "User-Agent":"NOVA-Intelligence-Agent/1.0"}
    if body is not None: headers["Content-Type"]="application/json"
    if token: headers["Authorization"]="Bearer "+token
    route = path if path.startswith("/api/v1/") else "/api/v1/intelligence"+path
    req=urllib.request.Request(api.rstrip("/")+route,data=body,headers=headers,method=method)
    with urllib.request.urlopen(req,timeout=20) as response: return json.loads(response.read().decode())
def save_state(value):
    STATE.parent.mkdir(parents=True,exist_ok=True)
    STATE.write_text(json.dumps(value),encoding="utf-8")
    try: STATE.chmod(0o600)
    except OSError: pass
def pair(api, code):
    result=request(api,"/pair","POST",{"code":code,"name":platform.node() or "NOVA endpoint","platform":platform.platform()})
    save_state({"token":result["token"],"device_id":result["device_id"],"api":api})
    print("Paired device:",result["device_id"])
NET_PREVIOUS = None
NET_PREVIOUS_AT = None

def telemetry():
    if psutil is None: raise RuntimeError("Install psutil first: python -m pip install psutil")
    global NET_PREVIOUS, NET_PREVIOUS_AT
    sampled_at = time.time()
    net = psutil.net_io_counters()
    sent_total = int(net.bytes_sent)
    received_total = int(net.bytes_recv)
    upload_bps = download_bps = 0.0
    if NET_PREVIOUS is not None and NET_PREVIOUS_AT is not None:
        elapsed = max(0.2, sampled_at - NET_PREVIOUS_AT)
        upload_bps = max(0.0, (sent_total - NET_PREVIOUS[0]) / elapsed)
        download_bps = max(0.0, (received_total - NET_PREVIOUS[1]) / elapsed)
    NET_PREVIOUS = (sent_total, received_total)
    NET_PREVIOUS_AT = sampled_at
    root_path = Path.home().anchor or "/"
    interfaces = []
    for name, stats in psutil.net_if_stats().items():
        interfaces.append({"name": str(name)[:80], "is_up": bool(stats.isup), "speed_mbps": int(stats.speed or 0)})
    return {
        "platform": platform.system(),
        "hostname": platform.node()[:120],
        "cpu_percent": psutil.cpu_percent(interval=0.2),
        "memory_percent": psutil.virtual_memory().percent,
        "disk_percent": psutil.disk_usage(root_path).percent,
        "network_upload_bps": upload_bps,
        "network_download_bps": download_bps,
        "interfaces": interfaces[:32],
        "process_count": len(psutil.pids()),
        "sampled_at": int(sampled_at)
    }

def scan():
    if platform.system()=="Windows":
        powershell=shutil.which("powershell") or shutil.which("pwsh")
        if not powershell: return {"engine":"Microsoft Defender","status":"unavailable","detail":"PowerShell not found; no malware verdict available."}
        cmd=[powershell,"-NoProfile","-NonInteractive","-Command","Start-MpScan -ScanType QuickScan; Get-MpThreatDetection | Select-Object -First 20 ThreatName,Resources,InitialDetectionTime,ActionSuccess | ConvertTo-Json -Compress"]
        try:
            out=subprocess.run(cmd,capture_output=True,text=True,timeout=1800,check=False)
            if out.returncode: return {"engine":"Microsoft Defender","status":"unavailable","detail":(out.stderr or "Defender scan failed")[:500]}
            return {"engine":"Microsoft Defender","status":"completed","detections":json.loads(out.stdout) if out.stdout.strip() else [],"confirmed":True}
        except Exception as e: return {"engine":"Microsoft Defender","status":"error","detail":str(e)[:300]}
    clamscan=shutil.which("clamscan")
    if not clamscan: return {"engine":"ClamAV","status":"unavailable","detail":"Install ClamAV (clamscan) to enable scanning. No malware verdict was produced."}
    targets=[str(Path.home()),"/tmp"]
    try:
        out=subprocess.run([clamscan,"-r","--infected","--no-summary",*targets],capture_output=True,text=True,timeout=1800,check=False)
        lines=[x[:500] for x in out.stdout.splitlines() if " FOUND" in x][:100]
        if out.returncode not in (0,1): return {"engine":"ClamAV","status":"error","detail":out.stderr[:400]}
        return {"engine":"ClamAV","status":"completed","detections":lines,"confirmed":True}
    except Exception as e: return {"engine":"ClamAV","status":"error","detail":str(e)[:300]}
def run_local_model(model, prompt):
    # Localhost-only Ollama; no hosted model endpoint is used.
    body = json.dumps({"model":model,"prompt":prompt,"stream":False}).encode()
    req = urllib.request.Request("http://127.0.0.1:11434/api/generate",data=body,
        headers={"Content-Type":"application/json","Accept":"application/json"},method="POST")
    with urllib.request.urlopen(req,timeout=900) as response:
        payload = json.loads(response.read().decode())
    return str(payload.get("response",""))[:190000]

def process_engineering_tasks(api, token):
    tasks = request(api,"/api/v1/engineering/agent/tasks",token=token).get("tasks",[])
    for task in tasks[:1]:
        task_id = str(task.get("task_id",""))
        try:
            result = run_local_model(str(task.get("model","")),str(task.get("prompt","")))
            request(api,"/api/v1/engineering/agent/tasks/result","POST",
                {"task_id":task_id,"status":"completed","result":result},token)
        except Exception as exc:
            try:
                request(api,"/api/v1/engineering/agent/tasks/result","POST",
                    {"task_id":task_id,"status":"failed","error":str(exc)[:1500]},token)
            except Exception as report_error:
                print("Could not report task failure:",str(report_error)[:200],file=sys.stderr)

def main():
    p=argparse.ArgumentParser(description="NOVA local endpoint agent")
    p.add_argument("--api",default=API_DEFAULT);p.add_argument("--pair-code");p.add_argument("--interval",type=int,default=15)
    args=p.parse_args()
    if args.pair_code: pair(args.api,args.pair_code);return
    if not STATE.exists(): sys.exit("Not paired. Run with --pair-code from System Intelligence.")
    cfg=json.loads(STATE.read_text());api=cfg.get("api",args.api);token=cfg["token"]
    print("NOVA agent running. Ctrl+C to stop.")
    while True:
        try:
            heartbeat=request(api,"/agent/heartbeat","POST",{"telemetry":{}},token)
            if heartbeat.get("backgroundEnabled"):
                request(api,"/agent/heartbeat","POST",{"telemetry":telemetry()},token)
            process_engineering_tasks(api,token)
            commands=request(api,"/agent/commands",token=token).get("commands",[])
            for command in commands:
                if command.get("kind")=="scan":
                    result=scan()
                    request(api,"/agent/scan-results","POST",{"scan_id":command["scan_id"],"result":result},token)
        except urllib.error.HTTPError as e:
            print("API error:",e.code,e.read().decode("utf-8","replace")[:500],file=sys.stderr)
        except Exception as e:
            print("Agent warning:",str(e)[:200],file=sys.stderr)
        time.sleep(max(5,min(args.interval,300)))
if __name__=="__main__": main()
