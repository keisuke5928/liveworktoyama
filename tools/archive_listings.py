#!/usr/bin/env python3
"""Keep ended job and company URLs alive after a listing leaves Hello Work.

Usage:
  python3 tools/archive_listings.py --recover   # rebuild archive.json from git history + current files
  python3 tools/archive_listings.py --update    # move listings that left hellowork.json into the archive

The live listing file (hellowork.json) keeps only open jobs, because Hello Work asks cancelled
listings to be taken down quickly. archive.json stores the slug, title, employer and town so
build.py can keep /<lang>/jobs/<id>/ and /<lang>/employers/c-.../ as notice pages instead of 404s.
"""
import datetime
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
AUTO = ROOT / "content" / "jobs_auto"
ARCHIVE = AUTO / "archive.json"
HELLOWORK = AUTO / "hellowork.json"
JOBSGO = AUTO / "jobsgo.json"
COMPANIES = AUTO / "companies.json"
REGIONS = {
    "toyama_city", "takaoka", "imizu", "tonami", "nanto", "oyabe", "himi", "uozu", "kurobe",
    "namerikawa", "kamiichi", "tateyama", "nyuzen", "asahi", "funahashi",
}
CATEGORIES = {
    "care", "manufacturing", "food", "retail", "construction", "logistics", "hotel", "office",
    "agriculture", "other",
}
EMPLOYMENT = {"full_time", "part_time", "contract", "dispatch"}
INFO_KEYS = ("employees", "founded", "website", "site_ok", "recruit_url", "site_url", "site_foreign_words")


def today_jst():
    return datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date().isoformat()


def norm_name(n):
    return re.sub(r"[\s\u3000]", "", n or "")


def company_slug(name):
    return "c-" + hashlib.md5(norm_name(name).encode("utf-8")).hexdigest()[:10]


def empty_archive():
    return {
        "note": "Ended Hello Work listings and company pages. Live open jobs stay in hellowork.json.",
        "updated": today_jst(),
        "companies": {},
        "jobs": {},
    }


def load_archive():
    if not ARCHIVE.exists():
        return empty_archive()
    data = json.loads(ARCHIVE.read_text(encoding="utf-8"))
    data.setdefault("companies", {})
    data.setdefault("jobs", {})
    return data


def save_archive(data):
    data["updated"] = today_jst()
    data["companies"] = dict(sorted(data["companies"].items()))
    data["jobs"] = dict(sorted(data["jobs"].items()))
    ARCHIVE.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"archive: {len(data['companies'])} companies, {len(data['jobs'])} ended jobs -> {ARCHIVE.relative_to(ROOT)}",
          file=sys.stderr)


def slim_job(j, closed=None):
    emp = j.get("employer_ja") or ""
    region = j.get("region") if j.get("region") in REGIONS else "toyama_city"
    category = j.get("category") if j.get("category") in CATEGORIES else "other"
    employment = j.get("employment") if j.get("employment") in EMPLOYMENT else "full_time"
    out = {
        "id": j["id"],
        "employer_ja": emp,
        "title_ja": (j.get("title_ja") or "")[:80],
        "region": region,
        "category": category,
        "employment": employment,
        "checked": j.get("checked") or "",
        "published": j.get("published") or "",
        "closed": closed or j.get("closed") or j.get("checked") or today_jst(),
    }
    if j.get("hellowork_no"):
        out["hellowork_no"] = j["hellowork_no"]
    if (j.get("basis") or {}).get("kind") == "hw_jlpt":
        out["basis"] = {"kind": "hw_jlpt"}  # its text must not say "open to foreign applicants"
    return out


def slim_info(info):
    if not isinstance(info, dict):
        return {}
    return {k: info[k] for k in INFO_KEYS if info.get(k) not in (None, "", [])}


def remember_company(archive, name, region=None, category=None, last_seen=None, info=None):
    if not name or "公開していません" in name:
        return
    slug = company_slug(name)
    rec = archive["companies"].setdefault(slug, {"name": name, "region": "toyama_city", "category": "other"})
    rec["name"] = name
    if region in REGIONS:
        rec["region"] = region
    if category in CATEGORIES:
        rec["category"] = category
    if last_seen and last_seen >= rec.get("last_seen", ""):
        rec["last_seen"] = last_seen
    merged = {**rec.get("info", {}), **slim_info(info)}
    if merged:
        rec["info"] = merged


def jobs_from_payload(data):
    if isinstance(data, dict) and isinstance(data.get("jobs"), list):
        return data["jobs"]
    if isinstance(data, list):
        return data
    return []


def ingest_jobs(archive, jobs, closed=None, company_info=None):
    company_info = company_info or {}
    for j in jobs:
        if not j.get("id") or not j.get("employer_ja"):
            continue
        remember_company(
            archive, j["employer_ja"], j.get("region"), j.get("category"),
            j.get("checked") or closed, company_info.get(j["employer_ja"]),
        )
        if closed:
            archive["jobs"][j["id"]] = slim_job(j, closed=closed)


def git_file_versions(rel):
    try:
        commits = subprocess.check_output(["git", "log", "--pretty=%H", "--", rel], cwd=ROOT, text=True).split()
    except subprocess.CalledProcessError:
        return
    for h in commits:
        try:
            blob = subprocess.check_output(["git", "show", f"{h}:{rel}"], cwd=ROOT, stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            continue
        try:
            yield json.loads(blob.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            continue


def current_open_jobs():
    if not HELLOWORK.exists():
        return []
    return jobs_from_payload(json.loads(HELLOWORK.read_text(encoding="utf-8")))


def recover():
    """Rebuild the archive from git history so URLs that already 404 can come back."""
    archive = empty_archive()
    info_by_name = {}
    for payload in git_file_versions("content/jobs_auto/companies.json"):
        if isinstance(payload, dict):
            for name, info in payload.items():
                info_by_name[name] = {**info_by_name.get(name, {}), **slim_info(info)}
                remember_company(archive, name, info=info)
    if COMPANIES.exists():
        current_info = json.loads(COMPANIES.read_text(encoding="utf-8"))
        for name, info in current_info.items():
            info_by_name[name] = {**info_by_name.get(name, {}), **slim_info(info)}
            remember_company(archive, name, info=info)

    seen_jobs = {}
    for rel in ("content/jobs_auto/jobsgo.json", "content/jobs_auto/hellowork.json"):
        path = ROOT / rel
        versions = list(git_file_versions(rel))
        if path.exists():
            versions.append(json.loads(path.read_text(encoding="utf-8")))
        for payload in versions:
            for j in jobs_from_payload(payload):
                if not j.get("id") or not j.get("employer_ja"):
                    continue
                prev = seen_jobs.get(j["id"])
                if not prev or (j.get("checked") or "") >= (prev.get("checked") or ""):
                    seen_jobs[j["id"]] = j
                remember_company(
                    archive, j["employer_ja"], j.get("region"), j.get("category"),
                    j.get("checked"), info_by_name.get(j["employer_ja"]),
                )

    open_ids = {j["id"] for j in current_open_jobs() if j.get("status", "open") == "open"}
    closed_on = today_jst()
    for jid, j in seen_jobs.items():
        if jid in open_ids:
            continue
        archive["jobs"][jid] = slim_job(j, closed=j.get("checked") or closed_on)
    save_archive(archive)
    return archive


def update_from_hellowork(previous_jobs, current_jobs, company_info=None, closed_on=None):
    """Record companies still listed, and move disappeared listings into the archive."""
    archive = load_archive()
    closed_on = closed_on or today_jst()
    company_info = company_info or (json.loads(COMPANIES.read_text(encoding="utf-8")) if COMPANIES.exists() else {})
    current_ids = {j["id"] for j in current_jobs if j.get("id")}
    ingest_jobs(archive, current_jobs, company_info=company_info)
    for j in previous_jobs:
        if j.get("id") and j["id"] not in current_ids:
            ingest_jobs(archive, [j], closed=closed_on, company_info=company_info)
    for jid in list(archive["jobs"]):
        if jid in current_ids:
            del archive["jobs"][jid]
    save_archive(archive)
    return archive


def main():
    if "--recover" in sys.argv:
        recover()
        return
    if "--update" in sys.argv:
        current = current_open_jobs()
        previous = current
        update_from_hellowork(previous, current)
        return
    print("Usage: python3 tools/archive_listings.py --recover | --update", file=sys.stderr)
    sys.exit(2)


if __name__ == "__main__":
    main()
