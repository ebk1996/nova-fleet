from __future__ import annotations
import json, os, sqlite3, threading, time, uuid
from pathlib import Path

class Store:
    def __init__(self, path: str | None = None):
        self.path = path or os.getenv("NOVA_DB_PATH", "./data/nova-command.sqlite3")
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        with self.connect() as db:
            db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, result TEXT, created REAL NOT NULL, updated REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, at REAL NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, details TEXT NOT NULL, previous_hash TEXT NOT NULL, entry_hash TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS strategies(agent TEXT PRIMARY KEY, version INTEGER NOT NULL, config TEXT NOT NULL, score REAL NOT NULL DEFAULT 0, updated REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS experiments(id TEXT PRIMARY KEY, agent TEXT NOT NULL, baseline REAL NOT NULL, candidate REAL NOT NULL, outcome TEXT NOT NULL, notes TEXT NOT NULL, created REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY, action TEXT NOT NULL, target TEXT NOT NULL, expires REAL NOT NULL, status TEXT NOT NULL, created REAL NOT NULL);
            CREATE INDEX IF NOT EXISTS tasks_status_created ON tasks(status, created);
            CREATE INDEX IF NOT EXISTS audit_at ON audit(at);
            """)

    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        return db

    def audit(self, actor: str, action: str, target: str, details: dict):
        import hashlib
        with self.lock, self.connect() as db:
            prev = db.execute("SELECT entry_hash FROM audit ORDER BY id DESC LIMIT 1").fetchone()
            previous = prev[0] if prev else "GENESIS"
            at = time.time(); body = json.dumps([at, actor, action, target, details], sort_keys=True, separators=(",", ":"))
            digest = hashlib.sha256((previous + body).encode()).hexdigest()
            db.execute("INSERT INTO audit(at,actor,action,target,details,previous_hash,entry_hash) VALUES(?,?,?,?,?,?,?)", (at,actor,action,target,json.dumps(details),previous,digest))
            return digest

    def create_task(self, kind: str, payload: dict):
        task_id = str(uuid.uuid4()); now = time.time()
        with self.lock, self.connect() as db:
            db.execute("INSERT INTO tasks VALUES(?,?,?,?,?,?,?)", (task_id,kind,json.dumps(payload),"queued",None,now,now))
        self.audit("api", "task.created", task_id, {"kind": kind})
        return task_id

    def task(self, task_id: str):
        with self.connect() as db:
            row = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
            return dict(row) if row else None

    def list_tasks(self, limit=50):
        with self.connect() as db:
            return [dict(r) for r in db.execute("SELECT * FROM tasks ORDER BY created DESC LIMIT ?", (limit,))]

    def next_task(self):
        with self.lock, self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT * FROM tasks WHERE status='queued' ORDER BY created LIMIT 1"
            ).fetchone()

            if not row:
                return None

            db.execute(
                "UPDATE tasks SET status='running',updated=? WHERE id=?",
                (time.time(), row["id"]),
            )

            updated = db.execute(
                "SELECT * FROM tasks WHERE id=?",
                (row["id"],),
            ).fetchone()

            return dict(updated) if updated else None

    def finish_task(self, task_id: str, result: dict, status="completed"):
        with self.lock, self.connect() as db:
            db.execute("UPDATE tasks SET status=?,result=?,updated=? WHERE id=?", (status,json.dumps(result),time.time(),task_id))
        self.audit("worker", "task."+status, task_id, {"result_type": result.get("type", "unknown")})

    def overview(self):
        with self.connect() as db:
            counts = {r['status']:r['n'] for r in db.execute("SELECT status,COUNT(*) n FROM tasks GROUP BY status")}
            return {"tasks": counts, "experiments": db.execute("SELECT COUNT(*) FROM experiments").fetchone()[0], "audit_entries": db.execute("SELECT COUNT(*) FROM audit").fetchone()[0]}

    def strategy(self, agent):
        with self.connect() as db:
            row=db.execute("SELECT * FROM strategies WHERE agent=?",(agent,)).fetchone()
            return dict(row) if row else {"agent":agent,"version":1,"config":"{}","score":0.0}

    def record_experiment(self, agent, baseline, candidate, notes):
        eid=str(uuid.uuid4()); outcome="accepted" if candidate > baseline else "rejected"; now=time.time()
        with self.lock, self.connect() as db:
            current=db.execute("SELECT version,score FROM strategies WHERE agent=?",(agent,)).fetchone()
            version=(current['version']+1) if current else 1
            score=max(candidate, current['score'] if current else 0)
            if outcome=="accepted":
                db.execute("INSERT INTO strategies(agent,version,config,score,updated) VALUES(?,?,?,?,?) ON CONFLICT(agent) DO UPDATE SET version=excluded.version,config=excluded.config,score=excluded.score,updated=excluded.updated",(agent,version,json.dumps({"last_learning_note":notes}),score,now))
            db.execute("INSERT INTO experiments VALUES(?,?,?,?,?,?,?)",(eid,agent,baseline,candidate,outcome,notes,now))
        self.audit("learning-engine", "experiment."+outcome, eid, {"agent":agent,"baseline":baseline,"candidate":candidate})
        return {"id":eid,"agent":agent,"baseline":baseline,"candidate":candidate,"outcome":outcome,"strategy_version":version if outcome=="accepted" else (current['version'] if current else 1)}
