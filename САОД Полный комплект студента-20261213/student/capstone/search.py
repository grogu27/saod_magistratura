"""Поиск в оперативной памяти по готовым графам HNSW и Vamana с подсчётом расстояний."""
import csv
import io
import json
from pathlib import Path

FIELDS = ["activity_id","dataset_id","index_sha256","query_id","method","k","width","answer_ids","exact_ids","matches","recall","D","oracle_distance_calls","build_distance_calls"]

def load():
    return json.loads(Path(__file__).with_name("dataset.json").read_text(encoding="utf-8"))

def distance2(a,b):
    if len(a)!=len(b):
        raise ValueError("Размерности запроса и вектора должны совпадать")
    return sum((u-v)**2 for u,v in zip(a,b))

def exact(data, query, k):
    if not 1<=k<=len(data["points"]):
        raise ValueError("Требуется 1 ≤ k ≤ N")
    return sorted(range(len(data["points"])), key=lambda i:(distance2(query,data["points"][i]),i))[:k]

def search(data, query, method, width, k):
    if not 1<=k<=width<=len(data["points"]):
        raise ValueError("Требуется 1 ≤ k ≤ ширина ≤ N")
    index = data["indexes"][method]
    cache = {}
    trace = []

    def rank(i):
        if i not in cache:
            cache[i] = distance2(data["points"][i],query)
        return (cache[i],i)

    def event(action,level,current,candidates,best,neighbors=(),new=()):
        trace.append({"action":action,"level":level,"current":current,"neighbors":list(neighbors),
                      "new_ids":list(new),"frontier":sorted(candidates,key=rank),
                      "retained":sorted(best,key=rank),"D":len(cache)})

    def hnsw_layer(start, level, ef):
        graph = index["layers"][level]
        frontier, best, seen = {start}, {start}, {start}
        first = [] if start in cache else [start]
        rank(start)
        event("start",level,start,frontier,best,new=first)
        while frontier:
            current = min(frontier,key=rank)
            frontier.remove(current)
            if rank(current)>max(map(rank,best)):
                event("boundary",level,current,frontier,best)
                break
            new = []
            for neighbor in graph[current]:
                if neighbor in seen:
                    continue
                seen.add(neighbor)
                if neighbor not in cache:
                    new.append(neighbor)
                key = rank(neighbor)
                if len(best)<ef or key<max(map(rank,best)):
                    frontier.add(neighbor)
                    best.add(neighbor)
                    if len(best)>ef:
                        best.remove(max(best,key=rank))
            event("expand",level,current,frontier,best,graph[current],new)
        else:
            event("empty",level,None,frontier,best)
        return sorted(best,key=rank)

    start = index["entry"]
    if method=="HNSW":
        for level in range(len(index["layers"])-1,0,-1):
            start = hnsw_layer(start,level,1)[0]
        answer = hnsw_layer(start,0,width)[:k]
    else:
        active, expanded = {start}, set()
        rank(start)
        event("start",0,start,active,active,new=[start])
        while active-expanded:
            current = min(active-expanded,key=rank)
            expanded.add(current)
            neighbors = index["neighbors"][current]
            new = [i for i in neighbors if i not in cache]
            for i in neighbors:
                rank(i)
            active = set(sorted(active.union(neighbors),key=rank)[:width])
            event("expand",0,current,active-expanded,active,neighbors,new)
        event("empty",0,None,(),active)
        answer = sorted(active,key=rank)[:k]
    return {"answer_ids":answer,"D":len(cache),"trace":trace}

def result_row(data, query, method, width, k, truth=None):
    result = search(data,query["vector"],method,width,k)
    if truth is None:
        truth = exact(data,query["vector"],k)
    answer = result["answer_ids"]
    matches = len(set(answer) & set(truth))
    return {"activity_id":"05-ann","dataset_id":data["id"],"index_sha256":data["indexes"][method]["sha256"],
            "query_id":query["id"],"method":method,"k":k,"width":width,
            "answer_ids":answer,"exact_ids":truth,"matches":matches,"recall":matches/k,"D":result["D"],
            "oracle_distance_calls":len(data["points"]),
            "build_distance_calls":data["indexes"][method].get("build_distance_calls")}

def series(data):
    rows = []
    for q in data["queries"]:
        truth = exact(data,q["vector"],data["k"])
        for method in ("HNSW","Vamana"):
            for width in data["widths"]:
                rows.append(result_row(data,q,method,width,data["k"],truth))
    return rows

def csv_text(rows):
    out = io.StringIO(newline="")
    writer = csv.DictWriter(out,fieldnames=FIELDS)
    writer.writeheader()
    for row in rows:
        writer.writerow({key:json.dumps(value,separators=(",",":")) if isinstance(value,list)
                         else value for key,value in row.items()})
    return out.getvalue()
