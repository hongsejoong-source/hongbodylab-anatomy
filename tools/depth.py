"""근육·신경의 층(깊이)을 해부학 교과서 기준으로 명시적으로 지정한다. (1=표층, 2=중간층, 3=심층)
parts.json 의 BodyParts3D 부품에 적용하며 여러 번 실행해도 결과가 같다. 도식 구조물의 층은 app/*.js 에서 지정."""
import json,re
P='data/parts.json'
d=json.load(open(P,encoding='utf-8'))
def norm(n): return re.sub(r'^(left|right) ','',n.replace(' left','').replace(' right',''))
# 표층: 피부·얕은근막 바로 아래
T1='''ascending part of trapezius|descending part of trapezius|transverse part of trapezius|acromial part of deltoid|clavicular part of deltoid|spinal part of deltoid
abdominal part of pectoralis major|clavicular part of pectoralis major|sternocostal part of pectoralis major|external oblique|sternocleidomastoid|platysma|sternohyoid
gluteus maximus|tensor fasciae latae|sartorius|rectus femoris|vastus lateralis|vastus medialis|gracilis|semitendinosus|long head of biceps femoris|short head of biceps femoris
lateral head of gastrocnemius|medial head of gastrocnemius|calcaneal tendon|tibialis anterior|fibularis longus|extensor digitorum longus|abductor hallucis|abductor digiti minimi of foot
long head of biceps brachii|short head of biceps brachii|long head of triceps brachii|lateral head of triceps brachii|brachioradialis|extensor carpi radialis longus|extensor carpi radialis brevis
extensor carpi ulnaris|extensor digitorum|extensor digiti minimi|flexor carpi radialis|humeral head of flexor carpi ulnaris|ulnar head of flexor carpi ulnaris|palmaris longus|abductor digiti minimi of hand|digastric'''.replace('\n','|').split('|')
# 중간층: 표층 근육 아래, 심층 근육 위
T2='''omohyoid|serratus anterior|pectoralis minor|rhomboid major|rhomboid minor|levator scapulae|splenius capitis|splenius cervicis|iliocostalis cervicis|iliocostalis thoracis|iliocostalis lumborum
longissimus capitis|longissimus cervicis|longissimus thoracis|spinalis|spinalis thoracis|supraspinatus|infraspinatus muscle|teres major|teres minor|coracobrachialis|brachialis|anconeus|medial head of triceps brachii
humeral head of pronator teres|ulnar head of pronator teres|flexor digitorum superficialis|abductor pollicis longus|extensor pollicis longus|extensor pollicis brevis|extensor indicis
abductor pollicis brevis|flexor pollicis brevis|superficial head of flexor pollicis brevis|opponens pollicis|flexor digiti minimi brevis of hand|opponens digiti minimi of hand|oblique head of adductor pollicis|transverse head of adductor pollicis
gluteus medius|semimembranosus|adductor longus|adductor magnus|adductor minimus|pectineus|soleus|plantaris|fibularis brevis|fibularis tertius|extensor hallucis longus|extensor hallucis brevis
flexor digitorum brevis|flexor hallucis brevis|medial head of flexor hallucis brevis|lateral head of flexor hallucis brevis|flexor digiti minimi brevis of foot|opponens digiti minimi of foot|oblique head of adductor hallucis|transverse head of adductor hallucis
scalenus anterior|scalenus medius|scalenus posterior|mylohyoid|stylohyoid|intermediate tendon|external intercostal muscle'''.replace('\n','|').split('|')
# 심층: 뼈·관절·내장 가까이
T3='''subscapularis|subclavius|supinator|pronator quadratus|flexor digitorum profundus|flexor pollicis longus|set of dorsal interossei of hand|set of palmar interossei of hand|set of lumbricals of hand
gluteus minimus|piriformis|gemellus superior|gemellus inferior|obturator internus|obturator externus|quadratus femoris|adductor brevis|iliacus|psoas major|vastus intermedius
popliteus|tibialis posterior|flexor digitorum longus|flexor hallucis longus|flexor accessorius|semispinalis capitis|semispinalis cervicis|semispinalis thoracis|cervical rotator|thoracic rotator|lumbar rotator
interspinalis thoracis|set of interspinales cervicis|set of interspinales lumborum|set of levatores costarum breves|set of levatores costarum longi|lateral lumbar intertransversarius|medial lumbar intertransversarius
set of anterior cervical intertransversarii|set of posterior cervical intertransversarii|serratus posterior inferior|serratus posterior superior|internal intercostal muscle|innermost intercostal muscle|transversus thoracis
diaphragm|coccygeus|iliococcygeus|pubococcygeus|puborectalis|perineal muscle|tendinous arch of levator ani|rectus capitis anterior|rectus capitis lateralis|rectus capitis posterior major|rectus capitis posterior minor
obliquus capitis inferior|obliquus capitis superior|longus capitis|inferior oblique part of longus colli|superior oblique part of longus colli|vertical intermediate part of longus colli
geniohyoid|thyrohyoid|sternothyroid|genioglossus|hyoglossus|uvular muscle|aryepiglotticus|palatopharyngeus|salpingopharyngeus|stylopharyngeus|superior pharyngeal constrictor|middle pharyngeal constrictor|inferior pharyngeal constrictor
levator veli palatini|tensor veli palatini|vocalis|thyro-arytenoid|lateral crico-arytenoid|posterior crico-arytenoid|oblique arytenoid|transverse arytenoid|oblique part of cricothyroid|straight part of cricothyroid
levator palpebrae superioris|tendon of levator palpebrae superioris|superior rectus|inferior rectus|medial rectus|lateral rectus|superior oblique|inferior oblique'''.replace('\n','|').split('|')
tier={}
for t,L in ((1,T1),(2,T2),(3,T3)):
    for n in L:
        assert n not in tier, ('중복',n); tier[n]=t
# 말초신경(BodyParts3D 두개신경 가지): 피부로 나가는 가지는 표층, 나머지는 안와·두개 깊은 곳
NT1=re.compile(r'supra-orbital|supratrochlear|infratrochlear|lacrimal')
ch=0; unk=[]
for p in d:
    n=norm(p['en'])
    if p['cat']=='muscle' and not p['id'].startswith('M_'):
        t=tier.get(n)
        if t is None: unk.append(n); continue
        if p.get('tier')!=t: ch+=1
        p['tier']=t
    elif p['cat']=='nerve':
        p['tier']=1 if NT1.search(n) else 3
json.dump(d,open(P,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('changed muscles',ch,'unmapped',sorted(set(unk)))
