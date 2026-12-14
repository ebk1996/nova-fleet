from __future__ import annotations
import hmac, json, os, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
from .agents import AGENTS, run_agent
from .learning import LearningEngine
from .policy import evaluate
from .store import Store

STORE=Store(); LEARNER=LearningEngine(STORE); TOKEN=os.getenv("NOVA_API_TOKEN","")
ALLOWED_TASKS={"agent_plan","learn","health_check","security_review","growth_plan","bounty_plan","swarm_review"}

def worker():
    while True:
        task=STORE.next_task()
        if not task: time.sleep(.5); continue
        try:
            payload=json.loads(task["payload"]); kind=task["kind"]
            if kind in {"agent_plan","growth_plan","security_review"}:
                agent=payload.get("agent", "seo" if kind=="growth_plan" else "security" if kind=="security_review" else "product")
                result=run_agent(agent,payload)
            elif kind=="bounty_plan": result=run_agent("bounty",payload)
            elif kind=="swarm_review":
                result={"type":"bounded_swarm_plan","agents":[run_agent(name,payload) for name in ("security","intelligence","engineering","fleet")],"external_actions":False}
            elif kind=="learn": result=LEARNER.run(payload["agent"],float(payload["baseline"]),payload["observations"],payload.get("note",""))
            elif kind=="health_check": result={"type":"health_check","apps":payload.get("apps",[]),"status":"queued_for_external_probe","note":"No network probing is performed by this service."}
            else: raise ValueError("unsupported task")
            STORE.finish_task(task["id"],result)
        except Exception as exc:
            STORE.finish_task(task["id"],{"error":str(exc)[:300]},"failed")

threading.Thread(target=worker,daemon=True,name="nova-task-worker").start()

class Handler(BaseHTTPRequestHandler):
    server_version="NOVACommand/0.1"
    def log_message(self, fmt, *args): print(json.dumps({"event":"http","message":fmt%args}))
    def send_json(self, status, obj):
        raw=json.dumps(obj).encode(); self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8"); self.send_header("Content-Length",str(len(raw))); self.send_header("Cache-Control","no-store"); self.end_headers(); self.wfile.write(raw)
    def authorized(self):
        if not TOKEN: return False
        supplied=self.headers.get("Authorization","")
        return hmac.compare_digest(supplied, "Bearer "+TOKEN)
    def read_json(self):
        size=int(self.headers.get("Content-Length","0"))
        if size>65536: raise ValueError("request body too large")
        return json.loads(self.rfile.read(size) or b"{}")
    def do_GET(self):
        path=urlparse(self.path).path
        if path=="/health": return self.send_json(200,{"ok":True,"service":"nova-command","version":"0.1.0","mode":"bounded"})
        if not self.authorized(): return self.send_json(401,{"error":"unauthorized"})
        if path=="/v1/overview": return self.send_json(200,STORE.overview())
        if path=="/v1/agents": return self.send_json(200,{"agents":[{"name":a,"domain":v.domain} for a,v in AGENTS.items()]})
        if path=="/v1/tasks": return self.send_json(200,{"tasks":STORE.list_tasks()})
        if path.startswith("/v1/tasks/"):
            task=STORE.task(path.rsplit("/",1)[-1]); return self.send_json(200,task) if task else self.send_json(404,{"error":"not_found"})
        return self.send_json(404,{"error":"not_found"})
    def do_POST(self):
        if not self.authorized(): return self.send_json(401,{"error":"unauthorized"})
        try: data=self.read_json()
        except Exception as exc: return self.send_json(400,{"error":str(exc)})
        path=urlparse(self.path).path
        if path=="/v1/tasks":
            kind=str(data.get("kind","")); payload=data.get("payload",{})
            if kind not in ALLOWED_TASKS or not isinstance(payload,dict): return self.send_json(400,{"error":"unsupported_task_or_payload"})
            if kind in {"agent_plan","growth_plan","security_review"} and payload.get("agent", "seo" if kind=="growth_plan" else "security" if kind=="security_review" else "product") not in AGENTS: return self.send_json(400,{"error":"unknown_agent"})
            tid=STORE.create_task(kind,payload); return self.send_json(202,{"id":tid,"status":"queued"})
        if path=="/v1/policy/check":
            result=evaluate(str(data.get("action","")),data.get("approval")); STORE.audit("api","policy.check",str(data.get("action","")),result); return self.send_json(200,result)
        if path=="/v1/learning/run":
            try: result=LEARNER.run(str(data["agent"]),float(data["baseline"]),data["observations"],str(data.get("note",""))); return self.send_json(200,result)
            except Exception as exc: return self.send_json(400,{"error":str(exc)[:300]})
        return self.send_json(404,{"error":"not_found"})

if __name__=="__main__":
    if not TOKEN: raise SystemExit("NOVA_API_TOKEN is required; refusing to start without authentication")
    host=os.getenv("NOVA_BIND_HOST","127.0.0.1"); port=int(os.getenv("NOVA_PORT","8787"))
    print(f"NOVA Command listening on http://{host}:{port}")
    ThreadingHTTPServer((host,port),Handler).serve_forever()
