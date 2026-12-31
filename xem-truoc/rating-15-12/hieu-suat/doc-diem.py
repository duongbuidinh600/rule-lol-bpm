"""Đọc 4 replay ở Downloads, đối chiếu với dữ liệu đã chốt. Chỉ lưu điểm."""
import json, pathlib, re, sys, runpy
here=pathlib.Path(__file__).resolve().parent
bpm=runpy.run_path('/Applications/Project/bpm-lol/.agents/skills/cham-diem-replay-lol/scripts/score_replays.py')
read=bpm['read_rofl_metadata']
data=json.loads((here.parent/'du-lieu.json').read_text())
hist={m['id']:m for m in json.loads((here.parents[2]/'site-bxh-lol/dist/history-data.js').read_text().split('=',1)[1].strip().rstrip(';'))}
src=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path.home()/'Downloads'
def key(ch): return re.sub('[^a-z]','',ch.lower())
def R(a,b,c=0):return (a-b)/(a+b+c) if a+b+c else 0
def lane(k):
    a,b=ps[k],ps[(k+5)%10]
    team=ps[:5] if k<5 else ps[5:]
    t=sum(p['kills'] for p in team); u=sum(p['kills'] for p in ps)-t
    def obj(i):return int(rows[i]['TOTAL_DAMAGE_DEALT_TO_OBJECTIVES'])
    v=(1.926+{'TOP':0,'MID':.07,'ADC':.13}[a['role']]
       +2.48*min(2,(a['kills']+a['assists'])/T)-5.58*a['deaths']/T
       +2.32*(a['kills']+a['assists'])/t+2.62*R(t,u,10)
       +4.95*a['gold']/sum(p['gold'] for p in team)
       +4.25*a['damage_dealt']/sum(p['damage_dealt'] for p in team)
       +.33*R(a['gold'],b['gold'])+.12*R(a['damage_dealt'],b['damage_dealt'],1000)
       +.25*R(a['vision_score'],b['vision_score'],10)+.04*R(obj(k),obj((k+5)%10),2500)
       +.076*max(0,25-T))
    return max(0,min(10,v))
weights={'SUPPORT':[7,12,5,24,3,10,4,24,8,3],'JUNGLE':[12,18,11,10,11,10,4,9,9,6]}
for m in data['games']:
    ver,meta,rows=read(src/(m['id']+'.rofl'))
    T=meta['gameLength']/60000
    ps=bpm['score_participants'](rows,T)
    history=hist[m['id']]
    assert (history['winner']=='blue')==m['win']
    for k,p in enumerate(ps):
        a=m['players'][k]
        assert key(a['champ'])==key(p['champion']) and p['team']==('A' if k<5 else 'B')
        assert p['role']=={'Rừng':'JUNGLE'}.get(a['role'],a['role'].upper())
        h=next(x for x in history['players'] if key(x['champion'])==key(p['champion']))
        assert h['grade']==a['grade'] and h['stats']['damage']==p['damage_dealt'] and h['stats']['gold']==p['gold']
        if p['role'] in weights:
            c=p['metrics']['adjusted_role_component_scores']
            val=sum(w*c[name] for name,w in zip(bpm['COMPONENTS'],weights[p['role']]))/100
        else:val=lane(k)
        saved=h.get('scoreParts',{}).get('performance')
        print(a['champ'],a['grade'],round(val,6),saved,round(val-saved,7) if saved is not None else '')
        a['perf']=saved if saved is not None else val
        a['source']='BXH' if saved is not None else 'ROFL'
(here/'diem.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
