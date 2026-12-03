"""'장기'로 잘못 분류된 근육 묶음(set of ...)을 muscle 팩으로 옮기고 근육으로 재분류한다. (1회 실행)"""
import json, re
D = 'data/'
P = json.load(open(D + 'parts.json', encoding='utf8'))
KO = {
 'levatores costarum breves': ('짧은갈비올림근', '갈비뼈를 올려 숨 들이쉼을 돕고 척추를 폄'),
 'levatores costarum longi': ('긴갈비올림근', '갈비뼈를 올려 숨 들이쉼을 돕고 척추를 폄'),
 'dorsal interossei of': ('등쪽뼈사이근(손)', '손가락을 벌림(집게·가운뎃·넷째 손가락)'),
 'palmar interossei of': ('손바닥쪽뼈사이근(손)', '손가락을 모음(집게·넷째·새끼 손가락)'),
 'lumbricals of': ('벌레근(손)', '손가락 첫마디(MP관절) 굽힘, 끝마디 폄 – 정교한 손 동작'),
 'anterior cervical intertransversarii': ('앞목가로돌기사이근', '목을 옆으로 굽히고 안정화'),
 'posterior cervical intertransversarii': ('뒤목가로돌기사이근', '목을 옆으로 굽히고 안정화'),
 'interspinales lumborum': ('허리가시사이근', '허리뼈를 뒤로 폄(젖힘)'),
 'interspinales cervicis': ('목가시사이근', '목뼈를 뒤로 폄(젖힘)'),
}
moved = 0
mus = bytearray(open(D + 'muscle.bin', 'rb').read())
org = open(D + 'organ.bin', 'rb').read()
for p in P:
    if p['pk'] != 'organ' or not p['en'].startswith('set of'): continue
    key = next((k for k in KO if k in p['en']), None)
    if not key: continue
    # organ 팩의 정점/인덱스 바이트를 muscle 팩 끝으로 복사
    vb = org[p['vo']:p['vo'] + p['vn'] * 6]
    ib = org[p['io']:p['io'] + p['inn'] * (4 if p['w'] else 2)]
    while len(mus) % 4: mus.append(0)
    p['vo'] = len(mus); mus += vb
    while len(mus) % 4: mus.append(0)
    p['io'] = len(mus); mus += ib
    while len(mus) % 4: mus.append(0)
    p['pk'] = 'muscle'; p['cat'] = 'muscle'; p['tier'] = 3
    side = '왼쪽 ' if 'left' in p['en'] else ('오른쪽 ' if 'right' in p['en'] else '')
    p['ko'] = side + KO[key][0]; p['fn'] = KO[key][1]
    moved += 1
open(D + 'muscle.bin', 'wb').write(mus)
json.dump(P, open(D + 'parts.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('moved', moved, 'muscle.bin', len(mus) // 1024, 'KB')
