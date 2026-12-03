"""parts.json 에 한글명, 기능 설명, 근육 층(tier), 긴뼈 축 끝점 등을 덧붙인다."""
import json, re, os, sys, math
HERE = os.path.dirname(__file__)
DATA = os.path.join(HERE, '..', 'data')
RAW = os.path.join(HERE, '..', 'raw', 'obj', 'isa_BP3D_4.0_obj_99')
parts = json.load(open(DATA + '/parts.json', encoding='utf8'))

# ---------------------------------------------------------------- 근육 사전: 영문 -> (한글, 기능)
M = {}
def m(en, ko, fn):
    M[en] = (ko, fn)
m('trapezius','등세모근','어깨뼈를 들어올리고 모으며 목을 뒤로 젖힘')
m('latissimus dorsi','넓은등근','팔을 뒤·아래로 당기고 안쪽으로 돌림(턱걸이 근육)')
m('deltoid','어깨세모근','팔을 옆·앞·뒤로 들어올림(어깨 둥근 모양)')
m('pectoralis major','큰가슴근','팔을 앞으로 모으고 안쪽으로 돌림(가슴 근육)')
m('pectoralis minor','작은가슴근','어깨뼈를 앞·아래로 당김, 숨 들이쉴 때 보조')
m('serratus anterior','앞톱니근','어깨뼈를 앞으로 밀고 고정(팔 밀기, 날개뼈 안정)')
m('rhomboid major','큰마름근','어깨뼈를 척추 쪽으로 모음')
m('rhomboid minor','작은마름근','어깨뼈를 척추 쪽으로 모음')
m('levator scapulae','어깨올림근','어깨뼈를 위로 올리고 목을 옆으로 굽힘')
m('supraspinatus','가시위근','팔 벌리기 시작 동작, 회전근개(어깨 안정)')
m('infraspinatus','가시아래근','팔을 바깥으로 돌림, 회전근개')
m('teres minor','작은원근','팔을 바깥으로 돌림, 회전근개')
m('teres major','큰원근','팔을 안쪽으로 돌리고 뒤로 당김')
m('subscapularis','어깨밑근','팔을 안쪽으로 돌림, 회전근개')
m('biceps brachii','위팔두갈래근','팔꿈치 굽힘, 아래팔 뒤침(알통 근육)')
m('brachialis','위팔근','팔꿈치를 굽히는 가장 강한 근육')
m('coracobrachialis','부리위팔근','팔을 앞으로 들고 몸쪽으로 모음')
m('triceps brachii','위팔세갈래근','팔꿈치를 폄(팔 뒤쪽 근육)')
m('anconeus','팔꿈치근','팔꿈치 폄 보조, 관절 안정')
m('brachioradialis','위팔노근','팔꿈치 굽힘(아래팔 중립 자세에서)')
m('pronator teres','원엎침근','아래팔을 안쪽으로 돌림(손바닥 아래로)')
m('pronator quadratus','네모엎침근','아래팔을 안쪽으로 돌림')
m('supinator','휘돌이근','아래팔을 바깥으로 돌림(손바닥 위로)')
m('flexor carpi radialis','노쪽손목굽힘근','손목 굽힘과 노쪽 기울임')
m('flexor carpi ulnaris','자쪽손목굽힘근','손목 굽힘과 새끼쪽 기울임')
m('palmaris longus','긴손바닥근','손목 굽힘, 손바닥 근막 긴장')
m('flexor digitorum superficialis','얕은손가락굽힘근','손가락 가운데마디 굽힘')
m('flexor digitorum profundus','깊은손가락굽힘근','손가락 끝마디 굽힘(주먹 쥐기)')
m('flexor pollicis longus','긴엄지굽힘근','엄지 끝마디 굽힘')
m('extensor carpi radialis longus','긴노쪽손목폄근','손목 폄과 노쪽 기울임')
m('extensor carpi radialis brevis','짧은노쪽손목폄근','손목 폄')
m('extensor carpi ulnaris','자쪽손목폄근','손목 폄과 새끼쪽 기울임')
m('extensor digitorum','손가락폄근','손가락 폄')
m('extensor digiti minimi','새끼폄근','새끼손가락 폄')
m('extensor indicis','집게폄근','집게손가락 폄')
m('extensor pollicis longus','긴엄지폄근','엄지 끝마디 폄')
m('extensor pollicis brevis','짧은엄지폄근','엄지 첫마디 폄')
m('abductor pollicis longus','긴엄지벌림근','엄지를 바깥으로 벌림')
m('abductor pollicis brevis','짧은엄지벌림근','엄지를 손바닥에서 멀리 벌림')
m('flexor pollicis brevis','짧은엄지굽힘근','엄지 첫마디 굽힘')
m('opponens pollicis','엄지맞섬근','엄지와 다른 손가락 맞대기(집기)')
m('adductor pollicis','엄지모음근','엄지를 손바닥 쪽으로 모음(쥐기 힘)')
m('abductor digiti minimi','새끼벌림근','새끼손가락(발가락)을 벌림')
m('flexor digiti minimi brevis','짧은새끼굽힘근','새끼손가락(발가락) 굽힘')
m('opponens digiti minimi','새끼맞섬근','새끼손가락을 엄지 쪽으로')
m('lumbrical','벌레근','손가락(발가락) 첫마디 굽힘, 끝마디 폄')
m('dorsal interosseous','등쪽뼈사이근','손가락(발가락)을 벌림')
m('palmar interosseous','손바닥쪽뼈사이근','손가락을 모음')
m('plantar interosseous','발바닥쪽뼈사이근','발가락을 모음')
m('rectus abdominis','배곧은근','몸통 굽힘(복근 식스팩), 복압 유지')
m('external oblique','배바깥빗근','몸통 회전·옆굽힘, 복압 유지')
m('internal oblique','배속빗근','몸통 회전·옆굽힘, 복압 유지')
m('transversus abdominis','배가로근','복벽을 조여 내장을 지지(코르셋 근육)')
m('transverse abdominal','배가로근','복벽을 조여 내장을 지지')
m('quadratus lumborum','허리네모근','허리를 옆으로 굽히고 12번째 갈비뼈 고정')
m('diaphragm','가로막(횡격막)','호흡의 주 근육, 수축하면 숨을 들이쉼')
m('external intercostal','바깥갈비사이근','갈비뼈를 들어올려 숨 들이쉼')
m('internal intercostal','속갈비사이근','갈비뼈를 내려 숨 내쉼')
m('innermost intercostal','가장속갈비사이근','숨 내쉴 때 갈비뼈를 내림')
m('iliocostalis','엉덩갈비근','척추를 세우고 옆으로 굽힘(척주세움근)')
m('longissimus','가장긴근','척추 폄·옆굽힘(척주세움근)')
m('spinalis','가시근','척추 폄(척주세움근)')
m('multifidus','뭇갈래근','척추를 마디마디 안정화·회전')
m('semispinalis','반가시근','머리·척추 폄과 회전')
m('splenius capitis','머리널판근','머리를 뒤로 젖히고 돌림')
m('splenius cervicis','목널판근','목을 뒤로 젖히고 돌림')
m('rotator','돌림근','척추를 미세하게 회전·안정화')
m('interspinalis','가시사이근','척추 폄')
m('intertransversarius','가로돌기사이근','척추를 옆으로 굽힘')
m('levator costarum','갈비올림근','갈비뼈를 올림')
m('serratus posterior superior','위뒤톱니근','갈비뼈를 올려 숨 들이쉼 보조')
m('serratus posterior inferior','아래뒤톱니근','갈비뼈를 내려 숨 내쉼 보조')
m('psoas major','큰허리근','엉덩관절 굽힘(다리 들기), 허리 안정')
m('psoas minor','작은허리근','허리 굽힘 보조')
m('iliacus','엉덩근','엉덩관절 굽힘(다리 들기)')
m('sternocleidomastoid','목빗근','고개를 돌리고 옆·앞으로 숙임')
m('scalenus anterior','앞목갈비근','목을 굽히고 첫째 갈비뼈를 올림(호흡 보조)')
m('scalenus medius','중간목갈비근','목을 굽히고 첫째 갈비뼈를 올림')
m('scalenus posterior','뒤목갈비근','목을 옆으로 굽히고 둘째 갈비뼈를 올림')
m('platysma','넓은목근','입꼬리를 아래로 당기고 목 피부를 긴장')
m('digastric','두힘살근','턱을 내리고 목뿔뼈를 올림(입 벌리기)')
m('mylohyoid','턱목뿔근','입바닥을 올리고 삼킴을 도움')
m('geniohyoid','턱끝목뿔근','목뿔뼈를 앞으로 당김')
m('stylohyoid','붓목뿔근','목뿔뼈를 위·뒤로 당김')
m('sternohyoid','복장목뿔근','목뿔뼈를 아래로 당김')
m('sternothyroid','복장방패근','방패연골(후두)을 아래로 당김')
m('thyrohyoid','방패목뿔근','후두를 올리고 목뿔뼈를 내림')
m('omohyoid','어깨목뿔근','목뿔뼈를 아래로 당김')
m('longus colli','목긴근','목을 앞으로 굽힘')
m('longus capitis','머리긴근','머리를 앞으로 굽힘')
m('rectus capitis anterior','앞머리곧은근','머리를 앞으로 굽힘')
m('rectus capitis lateralis','가쪽머리곧은근','머리를 옆으로 굽힘')
m('rectus capitis posterior major','큰뒤머리곧은근','머리를 뒤로 젖히고 돌림')
m('rectus capitis posterior minor','작은뒤머리곧은근','머리를 뒤로 젖힘')
m('obliquus capitis superior','위머리빗근','머리를 뒤로 젖힘')
m('obliquus capitis inferior','아래머리빗근','머리를 좌우로 돌림')
m('longissimus capitis','머리가장긴근','머리를 뒤로 젖히고 돌림')
m('masseter','깨물근','턱을 올려 음식을 씹음(가장 강한 씹기 근육)')
m('temporalis','관자근','턱을 올리고 뒤로 당김(씹기)')
m('medial pterygoid','안쪽날개근','턱을 올리고 옆으로 움직임(씹기)')
m('lateral pterygoid','가쪽날개근','입을 벌리고 턱을 앞·옆으로 이동')
m('orbicularis oculi','눈둘레근','눈을 감음(눈 깜박임)')
m('orbicularis oris','입둘레근','입술을 오므림(휘파람, 발음)')
m('zygomaticus major','큰광대근','입꼬리를 위·뒤로 당김(웃음)')
m('zygomaticus minor','작은광대근','윗입술을 올림')
m('buccinator','볼근','볼을 안으로 밀어 씹기·불기 보조')
m('occipitofrontalis','뒤통수이마근','눈썹을 올리고 이마 주름을 만듦')
m('frontalis','이마근','눈썹을 올리고 이마 주름을 만듦')
m('occipitalis','뒤통수근','두피를 뒤로 당김')
m('risorius','입꼬리당김근','입꼬리를 옆으로 당김')
m('levator labii superioris','윗입술올림근','윗입술을 올림')
m('depressor anguli oris','입꼬리내림근','입꼬리를 아래로 당김(찡그림)')
m('depressor labii inferioris','아랫입술내림근','아랫입술을 내림')
m('mentalis','턱끝근','아랫입술을 내밀고 턱에 주름을 만듦')
m('nasalis','코근','콧구멍을 벌리거나 좁힘')
m('procerus','눈살근','눈썹 사이 피부를 아래로 당김')
m('corrugator supercilii','눈썹주름근','눈썹을 모아 찡그림')
m('levator palpebrae superioris','위눈꺼풀올림근','윗눈꺼풀을 올려 눈을 뜸')
m('superior rectus','위곧은근','눈동자를 위로 움직임')
m('inferior rectus','아래곧은근','눈동자를 아래로 움직임')
m('medial rectus','안쪽곧은근','눈동자를 안쪽(코쪽)으로 움직임')
m('lateral rectus','가쪽곧은근','눈동자를 바깥으로 움직임')
m('superior oblique','위빗근','눈동자를 아래·바깥으로 돌림')
m('inferior oblique','아래빗근','눈동자를 위·바깥으로 돌림')
m('levator ani','항문올림근','골반바닥을 받쳐 장기를 지지, 배변 조절')
m('iliococcygeus','엉덩꼬리근','골반바닥 지지')
m('pubococcygeus','두덩꼬리근','골반바닥 지지, 소변·배변 조절')
m('puborectalis','두덩곧창자근','항문 직장각을 만들어 배변 조절')
m('coccygeus','꼬리근','골반바닥 지지, 꼬리뼈 당김')
m('obturator internus','속폐쇄근','엉덩관절을 바깥으로 돌림')
m('obturator externus','바깥폐쇄근','엉덩관절을 바깥으로 돌림')
m('piriformis','궁둥구멍근','엉덩관절을 바깥으로 돌림(좌골신경 인접)')
m('gemellus superior','위쌍둥이근','엉덩관절 바깥돌림')
m('gemellus inferior','아래쌍둥이근','엉덩관절 바깥돌림')
m('quadratus femoris','넙다리네모근','엉덩관절 바깥돌림')
m('gluteus maximus','큰볼기근','고관절을 펴고 바깥으로 돌림(일어서기·계단)')
m('gluteus medius','중간볼기근','다리를 벌리고 걸을 때 골반을 수평 유지')
m('gluteus minimus','작은볼기근','다리를 벌리고 안쪽으로 돌림')
m('tensor fasciae latae','넙다리근막긴장근','다리를 들고 벌림, 장경인대 긴장')
m('sartorius','넙다리빗근','엉덩·무릎 굽힘, 다리 꼬기(가장 긴 근육)')
m('rectus femoris','넙다리곧은근','무릎을 펴고 고관절을 굽힘')
m('vastus lateralis','가쪽넓은근','무릎을 폄(대퇴사두근)')
m('vastus medialis','안쪽넓은근','무릎을 폄, 무릎뼈 안정(대퇴사두근)')
m('vastus intermedius','중간넓은근','무릎을 폄(대퇴사두근)')
m('gracilis','두덩정강근(박근)','다리를 모으고 무릎 굽힘')
m('pectineus','두덩근','다리를 모으고 굽힘')
m('adductor longus','긴모음근','다리를 모음')
m('adductor brevis','짧은모음근','다리를 모음')
m('adductor magnus','큰모음근','다리를 모으고 고관절을 폄')
m('biceps femoris','넙다리두갈래근','무릎을 굽히고 고관절을 폄(햄스트링)')
m('semitendinosus','반힘줄근','무릎을 굽히고 고관절을 폄(햄스트링)')
m('semimembranosus','반막근','무릎을 굽히고 고관절을 폄(햄스트링)')
m('popliteus','오금근','무릎 잠금을 풀고 굽힘 시작')
m('tibialis anterior','앞정강근','발목을 들어올림(발등굽힘), 발 안쪽 올림')
m('tibialis posterior','뒤정강근','발바닥굽힘, 발 안쪽 돌림, 아치 지지')
m('extensor hallucis longus','긴엄지폄근(발)','엄지발가락 폄, 발등굽힘')
m('extensor digitorum longus','긴발가락폄근','발가락 폄, 발등굽힘')
m('extensor digitorum brevis','짧은발가락폄근','발가락 폄')
m('fibularis tertius','셋째종아리근','발등굽힘, 발 바깥쪽 올림')
m('fibularis longus','긴종아리근','발 바깥쪽 들어올림, 발바닥 아치 지지')
m('fibularis brevis','짧은종아리근','발 바깥쪽 들어올림')
m('gastrocnemius','장딴지근','발끝으로 서기(발바닥굽힘), 무릎 굽힘')
m('soleus','가자미근','발바닥굽힘, 서 있는 자세 유지')
m('plantaris','장딴지빗근','발바닥굽힘 보조')
m('flexor digitorum longus','긴발가락굽힘근','발가락 굽힘, 발바닥굽힘')
m('flexor hallucis longus','긴엄지굽힘근(발)','엄지발가락 굽힘(걸을 때 밀어내기)')
m('flexor digitorum brevis','짧은발가락굽힘근','발가락 굽힘')
m('flexor hallucis brevis','짧은엄지굽힘근(발)','엄지발가락 굽힘')
m('abductor hallucis','엄지벌림근','엄지발가락 벌림, 아치 지지')
m('adductor hallucis','엄지모음근(발)','엄지발가락 모음')
m('quadratus plantae','발바닥네모근','발가락 굽힘 보조')
m('flexor retinaculum','굽힘근지지띠','힘줄이 튀어나오지 않게 고정')
m('constrictor','인두수축근','삼킬 때 인두를 조여 음식을 내려보냄')
m('palatopharyngeus','입천장인두근','삼킴 때 인두를 올림')
m('salpingopharyngeus','인두관인두근','삼킴 때 인두를 올림')
m('stylopharyngeus','붓인두근','삼킴 때 인두를 올림')
m('tensor veli palatini','입천장긴장근','연구개를 긴장시킴')
m('levator veli palatini','입천장올림근','연구개를 올려 삼킴 때 코 쪽을 막음')
m('thyro-arytenoid','방패모뿔근','성대를 이완시켜 목소리 높이 조절')
m('vocalis','성대근','성대 긴장 조절(발성)')
m('cricothyroid','반지방패근','성대를 긴장시킴(높은 음)')
m('cricoarytenoid','반지모뿔근','성대를 열고 닫음')
m('arytenoid','모뿔근','성대를 닫음')
m('tongue','혀','맛·삼킴·발음')
m('papillary muscle','유두근','심장 판막 끈을 당겨 역류 방지')
m('perineal muscle','회음근','골반바닥 아래 층 지지, 배뇨 조절')
m('sphincter','조임근','통로를 조여 열고 닫음')
m('bulbospongiosus','망울해면체근','배뇨·사정 보조')
m('ischiocavernosus','궁둥해면체근','발기 유지')
m('cremaster','고환올림근','고환을 올림(온도 조절)')
m('tendinous arch','힘줄활','골반바닥 근육의 부착부')
m('auricular','귓바퀴근','귓바퀴를 미세하게 움직임')
m('subclavius','빗장밑근','빗장뼈를 아래로 당겨 고정')
m('rectus sheath','배곧은근집','배곧은근을 감싸는 막')
m('trachealis','기관근','기관 지름 조절')

# 문자열 단어 치환 (사전 키 매칭이 안 될 때 구성형 번역)
W = {
 'left':'왼쪽','right':'오른쪽','anterior':'앞','posterior':'뒤','superior':'위','inferior':'아래','medial':'안쪽','lateral':'가쪽',
 'middle':'중간','proximal':'몸쪽','distal':'먼쪽','upper':'위','lower':'아래','ascending':'오름','descending':'내림','transverse':'가로',
 'long':'긴','short':'짧은','superficial':'얕은','deep':'깊은','common':'온','internal':'속','external':'바깥','major':'큰','minor':'작은',
 'oblique':'빗','dorsal':'등쪽','palmar':'손바닥쪽','plantar':'발바닥쪽','ventral':'배쪽','central':'중심','principal':'주','accessory':'부',
 'artery':'동맥','arteries':'동맥','vein':'정맥','veins':'정맥','branch':'가지','tributary':'속가지','trunk':'줄기','segment':'구역','part':'부분',
 'head':'갈래','belly':'힘살','tendon':'힘줄','set':'무리','subdivision':'분지','variant':'변이','region':'영역','zone':'구역',
 'cerebral':'대뇌','cerebellar':'소뇌','carotid':'목','subclavian':'빗장밑','axillary':'겨드랑','brachial':'위팔','radial':'노','ulnar':'자',
 'interosseous':'뼈사이','femoral':'넙다리','popliteal':'오금','tibial':'정강','fibular':'종아리','iliac':'엉덩','renal':'콩팥','hepatic':'간',
 'splenic':'비장','mesenteric':'장간막','gastric':'위','coronary':'관상','pulmonary':'폐','aortic':'대동맥','aorta':'대동맥','vertebral':'척추',
 'basilar':'뇌바닥','facial':'얼굴','temporal':'관자','occipital':'뒤통수','maxillary':'위턱','mandibular':'아래턱','lingual':'혀','thyroid':'갑상',
 'jugular':'목','cardiac':'심장','intercostal':'갈비사이','lumbar':'허리','sacral':'엉치','digital':'손가락','metacarpal':'손허리','metatarsal':'발허리',
 'cervical':'목','thoracic':'가슴','frontal':'이마','parietal':'마루','ophthalmic':'눈','orbital':'안와','nasal':'코','palatine':'입천장','pharyngeal':'인두',
 'esophageal':'식도','bronchial':'기관지','bronchus':'기관지','tracheal':'기관','vena':'정맥','cava':'대','caval':'대','portal':'문맥','azygos':'홀정맥',
 'cephalic':'노쪽피부','basilic':'자쪽피부','saphenous':'두렁','great':'큰','small':'작은','epigastric':'배벽','gluteal':'볼기','pudendal':'음부',
 'obturator':'폐쇄','circumflex':'휘돌이','profunda':'깊은','collateral':'곁','recurrent':'되돌이','perforating':'뚫는','ethmoidal':'벽','supra-orbital':'눈확위',
 'supratrochlear':'도르래위','infratrochlear':'도르래아래','lacrimal':'눈물','ciliary':'섬모체','optic':'시','oculomotor':'눈돌림','trochlear':'도르래',
 'nasociliary':'코섬모체','ganglion':'신경절','nerve':'신경','tract':'로','chiasm':'교차','cortex':'피질','gyrus':'이랑','sulcus':'고랑','lobe':'엽',
 'ventricle':'심실','atrium':'심방','valve':'판막','cusp':'판','leaflet':'판막첨','wall':'벽','cavity':'강','duct':'관','gland':'샘','tooth':'치아',
 'incisor':'앞니','canine':'송곳니','premolar':'작은어금니','molar':'어금니','secondary':'영구','first':'첫째','second':'둘째','third':'셋째','fourth':'넷째',
 'fifth':'다섯째','sixth':'여섯째','seventh':'일곱째','eighth':'여덟째','ninth':'아홉째','tenth':'열째','eleventh':'열한째','twelfth':'열두째',
 'thumb':'엄지','index':'집게','finger':'손가락','ring':'넷째','little':'새끼','toe':'발가락','foot':'발','hand':'손','wrist':'손목','forearm':'아래팔',
 'arm':'위팔','leg':'종아리','thigh':'넙다리','lung':'폐','liver':'간','kidney':'콩팥','stomach':'위','heart':'심장','brain':'뇌','spinal':'척수','cord':'수',
 'skin':'피부','ligament':'인대','cartilage':'연골','membrane':'막','capsule':'주머니','retinaculum':'지지띠','fascia':'근막','muscle':'근육','bone':'뼈',
 'tree':'나무','vascular':'혈관','arterial':'동맥','venous':'정맥','of':'의','to':'로 가는','and':'과','with':'와','the':'',
}

# ---------------------------------------------------------------- 뼈
ORD = {'first':1,'second':2,'third':3,'fourth':4,'fifth':5,'sixth':6,'seventh':7,'eighth':8,'ninth':9,'tenth':10,'eleventh':11,'twelfth':12}
FING = {'thumb':'엄지','index finger':'집게','middle finger':'가운뎃','ring finger':'넷째','little finger':'새끼','big toe':'엄지발가락','second toe':'둘째발가락','third toe':'셋째발가락','fourth toe':'넷째발가락','little toe':'새끼발가락'}
PH = {'proximal':'첫마디뼈','middle':'중간마디뼈','distal':'끝마디뼈'}
B = {
 'atlas':('고리뼈(C1)','머리를 받치고 끄덕이게 하는 첫째 목뼈'),
 'axis':('중쇠뼈(C2)','머리를 좌우로 돌리는 축이 되는 둘째 목뼈'),
 'calcaneus':('발꿈치뼈','발뒤꿈치를 이루며 체중을 지지'),
 'talus':('목말뼈','정강뼈와 발을 연결하는 발목뼈'),
 'cuboid bone':('입방뼈','발 바깥쪽 아치 형성'),
 'navicular bone':('발배뼈','발 안쪽 아치 형성'),
 'medial cuneiform bone':('안쪽쐐기뼈','발 안쪽 아치'),'intermediate cuneiform bone':('중간쐐기뼈','발 아치'),'lateral cuneiform bone':('가쪽쐐기뼈','발 아치'),
 'capitate':('알머리뼈','손목의 가장 큰 뼈'),'hamate':('갈고리뼈','손목 새끼쪽 뼈'),'lunate':('반달뼈','손목 중앙 뼈'),'pisiform':('콩알뼈','손목 새끼쪽 작은 뼈'),
 'scaphoid':('손배뼈','손목 엄지쪽 뼈, 골절이 흔함'),'trapezium':('큰마름뼈','엄지 관절 형성'),'trapezoid':('작은마름뼈','손목 뼈'),'triquetral':('세모뼈','손목 뼈'),
 'clavicle':('빗장뼈(쇄골)','어깨를 몸통에 연결하는 S자 뼈, 골절 흔함'),
 'scapula':('어깨뼈(견갑골)','팔 움직임의 토대가 되는 삼각형 뼈'),
 'humerus':('위팔뼈','어깨~팔꿈치를 잇는 위팔의 뼈'),
 'radius':('노뼈','아래팔 엄지쪽 뼈, 손목 움직임에 관여'),
 'ulna':('자뼈','아래팔 새끼쪽 뼈, 팔꿈치 관절 형성'),
 'femur':('넙다리뼈(대퇴골)','인체에서 가장 길고 강한 뼈'),
 'tibia':('정강뼈','종아리 안쪽의 굵은 뼈, 체중 지지'),
 'fibula':('종아리뼈','종아리 바깥쪽 가는 뼈, 근육 부착'),
 'patella':('무릎뼈(슬개골)','무릎을 폄을 돕는 종자뼈'),
 'hip bone':('볼기뼈(관골)','엉덩뼈·궁둥뼈·두덩뼈가 합쳐진 골반의 뼈'),
 'sacrum':('엉치뼈(천골)','다섯 개 엉치뼈가 합쳐진 골반 뒤벽'),
 'coccyx':('꼬리뼈(미골)','척추의 맨 아래 끝'),
 'manubrium':('복장뼈자루','복장뼈 위쪽, 빗장뼈·첫째 갈비뼈와 연결'),
 'body of sternum':('복장뼈몸통','가슴 중앙의 납작한 뼈, 심장 보호'),
 'xiphoid process':('칼돌기','복장뼈 아래 끝'),
 'mandible':('아래턱뼈','얼굴에서 유일하게 움직이는 뼈(씹기)'),
 'maxilla':('위턱뼈','위 치아를 지지하고 코·눈확 형성'),
 'frontal bone':('이마뼈','이마와 눈확 윗부분'),'parietal bone':('마루뼈','머리뼈 위·옆면'),'occipital bone':('뒤통수뼈','머리뼈 뒤·아래, 대후두공이 있음'),
 'temporal bone':('관자뼈','귀 속 구조를 담는 머리뼈 옆면'),'sphenoid bone':('나비뼈','머리뼈 바닥 중앙, 나비 모양'),'ethmoid':('벌집뼈','코 안 위쪽과 눈확 안쪽벽'),
 'zygomatic bone':('광대뼈','볼의 튀어나온 뼈'),'nasal bone':('코뼈','콧등을 이룸'),'lacrimal bone':('눈물뼈','눈확 안쪽의 작은 뼈'),'palatine bone':('입천장뼈','입천장 뒤쪽'),
 'vomer':('보습뼈','코중격 아래 뒤쪽'),'inferior nasal concha':('아래콧조개','콧속 공기를 데우고 습도 조절'),'hyoid bone':('목뿔뼈','목 앞 U자형 뼈, 혀와 후두 지지'),
 'sesamoid bone':('종자뼈','힘줄 속에 있는 작은 뼈'),
}
def bone_ko(en0):
    e = re.sub(r'\b(left|right)\b ?', '', en0).strip()
    side = '왼쪽 ' if 'left' in en0 else ('오른쪽 ' if 'right' in en0 else '')
    m_ = re.match(r'^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) (cervical|thoracic|lumbar) vertebra$', e)
    if m_:
        n = ORD[m_.group(1)]; k = {'cervical':('목뼈','C'),'thoracic':('등뼈','T'),'lumbar':('허리뼈','L')}[m_.group(2)]
        return f'제{n}{k[0]}({k[1]}{n})', {'cervical':'목을 지지하고 머리를 움직이게 하는 척추뼈','thoracic':'갈비뼈와 관절하며 가슴우리를 이루는 척추뼈','lumbar':'체중을 가장 많이 받는 크고 튼튼한 척추뼈'}[m_.group(2)]
    m_ = re.match(r'^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) rib$', e)
    if m_:
        n = ORD[m_.group(1)]; return side + f'제{n}갈비뼈', '가슴우리를 이뤄 심장·폐를 보호하고 호흡을 도움'
    m_ = re.match(r'^(first|second|third|fourth|fifth) (metacarpal|metatarsal) bone$', e)
    if m_:
        return side + f'제{ORD[m_.group(1)]}' + ('손허리뼈' if m_.group(2)=='metacarpal' else '발허리뼈'), '손바닥(발등)을 이루는 긴 뼈'
    m_ = re.match(r'^(proximal|middle|distal) phalanx of (.+)$', e)
    if m_:
        f = m_.group(2); f = re.sub(r'\b(left|right)\b ?','',f).strip()
        return side + FING.get(f, f) + ' ' + PH[m_.group(1)], '손가락·발가락을 이루는 작은 뼈'
    m_ = re.match(r'^navicular bone of (left|right) foot$', en0)
    if m_: return side + '발배뼈', '발 안쪽 아치 형성'
    m_ = re.match(r'^sesamoid bone of (left|right) foot$', en0)
    if m_: return side + '종자뼈(발)', '힘줄 속에 있는 작은 뼈'
    if e in B: return side + B[e][0], B[e][1]
    return None

# ---------------------------------------------------------------- 공용 구성형 번역
def side_of(en):
    return ('왼쪽 ' if re.search(r'\bleft\b', en) else '') + ('오른쪽 ' if re.search(r'\bright\b', en) else '')
def compose(en):
    s = re.sub(r'\b(left|right)\b ?', '', en).strip()
    chunks = re.split(r' of ', s)
    out = []
    for c in reversed(chunks):
        ws = [W.get(w, w) for w in c.split()]
        out.append(' '.join(x for x in ws if x))
    return ' 의 '.join(out).replace(' 의 ', '의 ')
def muscle_lookup(en):
    s = re.sub(r'\b(left|right)\b ?', '', en).strip()
    cand = None
    for k in M:
        if re.search(r'(^|\W)' + re.escape(k) + r's?($|\W)', s):
            if cand is None or len(k) > len(cand): cand = k
    return cand
QUAL = {'long head':'긴갈래','short head':'짧은갈래','lateral head':'가쪽갈래','medial head':'안쪽갈래','deep head':'깊은갈래','superficial head':'얕은갈래',
 'humeral head':'위팔갈래','ulnar head':'자갈래','radial head':'노갈래','oblique head':'빗갈래','transverse head':'가로갈래','clavicular part':'빗장부분','sternocostal part':'복장갈비부분',
 'abdominal part':'배부분','acromial part':'봉우리부분','spinal part':'가시부분','scapular part':'어깨뼈부분','ascending part':'오름부분','descending part':'내림부분','transverse part':'가로부분',
 'oblique part':'빗부분','straight part':'곧은부분','anterior head':'앞갈래','posterior head':'뒤갈래','lateral part':'가쪽부분','medial part':'안쪽부분','superior part':'위부분','inferior part':'아래부분',
 'anterolateral head':'앞가쪽갈래','posteromedial head':'뒤안쪽갈래','superficial part':'얕은부분','deep part':'깊은부분','upper part':'위부분','lower part':'아래부분','middle part':'중간부분'}

DESC_CAT = {
 'bone':'뼈대(골격)를 이루어 몸을 지지하고 장기를 보호하며 근육이 붙는 지렛대 역할을 합니다.',
 'muscle':'수축하여 관절을 움직이거나 자세를 유지하는 골격근입니다.',
 'artery':'심장에서 나온 산소가 풍부한 혈액을 몸 각 부위로 운반하는 혈관입니다.',
 'vein':'조직을 거친 혈액을 심장으로 되돌려 보내는 혈관입니다.',
 'nerve':'뇌와 몸 사이에서 감각·운동 신호를 전달하는 신경입니다.',
 'cns':'중추신경계(뇌·척수)의 구조로 몸의 모든 기능을 통합·조절합니다.',
 'cartilage':'뼈 사이의 충격을 흡수하고 관절·기도 등을 유연하게 지지하는 연골 구조입니다.',
 'ligament':'뼈와 뼈(또는 구조물)를 연결해 관절을 안정시키는 섬유 조직입니다.',
 'organ':'내장 기관 및 부속 구조입니다.',
 'lymph':'림프(면역) 기관으로 면역 세포를 만들고 걸러내는 역할을 합니다.',
 'other':'기타 해부학적 구조입니다.',
}
ORG = {
 'heart':('심장','혈액을 온몸으로 뿜어내는 근육성 펌프'),
 'liver':('간','해독, 담즙 생성, 영양소 저장·대사'),'gallbladder':('쓸개(담낭)','간에서 만든 담즙을 저장·농축'),
 'stomach':('위','음식을 산으로 분해하고 섞음'),'esophagus':('식도','입에서 위로 음식을 이동'),
 'duodenum':('십이지장','위 다음 소장 첫 부분, 소화액 합류'),'rectum':('곧창자(직장)','대변을 저장하다 배출'),'appendix':('충수(막창자꼬리)','대장 시작부의 작은 꼬리 모양 돌출'),
 'ascending colon':('상행결장','대변 수분을 흡수하며 위로 올라감'),'transverse colon':('횡행결장','대장의 가로 부분'),'descending colon':('하행결장','대변을 아래로 이동·수분 흡수'),
 'sigmoid colon':('S상결장','직장으로 이어지는 S자 모양 대장'),
 'urinary bladder':('방광','소변을 저장'),'ureter':('요관','콩팥에서 방광으로 소변을 보냄'),'kidney':('콩팥(신장)','혈액을 걸러 소변을 만들고 체액 조절'),
 'adrenal gland':('부신','스트레스·혈압 조절 호르몬 분비'),'spleen':('비장','혈액 여과, 면역 기능'),'pancreas':('이자(췌장)','소화효소와 인슐린 분비'),
 'testis':('고환','정자와 남성호르몬 생성'),'tongue':('혀','맛 감각·삼킴·발음'),'submandibular gland':('턱밑샘','침 분비'),
 'trachea':('기관','공기가 폐로 가는 통로'),'main bronchus':('주기관지','기관에서 갈라져 폐로 들어가는 기도'),
 'lung':('폐','산소와 이산화탄소를 교환'),'thyroid gland':('갑상샘','신진대사를 조절하는 호르몬 분비'),
 'eyeball':('눈알(안구)','빛을 받아 시각 정보를 만듦'),'lens':('수정체','빛을 굴절시켜 망막에 초점을 맞춤'),'cornea':('각막','눈 앞쪽의 투명한 창'),'iris':('홍채','동공 크기를 조절'),
 'sclera':('공막','눈의 흰자위 보호막'),'retina':('망막','빛을 신호로 바꾸는 층'),'thymus':('가슴샘(흉선)','T림프구 성숙(소아기에 활발)'),
 'tooth':('치아','음식을 자르고 씹음'),'gingiva':('잇몸','치아를 둘러싼 점막'),'penis':('음경','배뇨·생식 기관'),
 'valve':('판막','혈액이 한 방향으로만 흐르게 함'),'diaphragm':('가로막','호흡 근육'),'bronch':('기관지','폐 속 공기 통로 가지'),
 'biliary':('담관','담즙이 흐르는 관'),
 'sternum':('복장뼈','가슴 중앙의 납작한 뼈'),
}
CNS = {
 'cerebellum':('소뇌','운동 협응·균형 조절'),'corpus callosum':('뇌들보(뇌량)','좌우 대뇌반구를 연결'),'hypothalamus':('시상하부','체온·식욕·호르몬 조절'),
 'thalamus':('시상','감각 정보를 대뇌로 중계'),'brainstem':('뇌줄기(뇌간)','호흡·심박 등 생명 기능 조절'),'midbrain':('중뇌','시청각 반사와 운동 조절'),
 'pons':('다리뇌(교뇌)','대뇌와 소뇌를 연결'),'medulla oblongata':('숨뇌(연수)','호흡·심장 박동 중추'),'spinal cord':('척수','뇌와 몸 사이의 신호 고속도로'),
 'hippocampus':('해마','기억 형성'),'amygdala':('편도체','감정(공포 등) 처리'),'fornix':('뇌활','해마와 다른 뇌 부위 연결'),
 'caudate':('꼬리핵','운동 조절(기저핵)'),'putamen':('조가비핵','운동 조절(기저핵)'),'globus pallidus':('창백핵','운동 조절(기저핵)'),
 'ventricle':('뇌실','뇌척수액이 차 있는 공간'),'gyrus':('이랑(뇌회)','대뇌 피질의 주름 부분'),'insula':('섬엽','내장 감각·감정'),
 'cerebral hemisphere':('대뇌반구','사고·감각·운동의 최고 중추'),'cerebrum':('대뇌','사고·감각·운동의 최고 중추'),
}

def lookup_simple(table, en):
    s = re.sub(r'\b(left|right)\b ?', '', en).strip()
    best = None
    for k in table:
        if re.search(r'(^|\W)' + re.escape(k), s):
            if best is None or len(k) > len(best): best = k
    return best

# ---------------------------------------------------------------- 근육 층
SUP = ['trapezius','latissimus','pectoralis major','deltoid','sternocleidomastoid','platysma','external oblique','rectus abdominis','gluteus maximus',
 'biceps brachii','triceps brachii','brachioradialis','flexor carpi','palmaris','extensor digitorum','extensor carpi','extensor digiti','gastrocnemius','sartorius',
 'rectus femoris','vastus lateralis','biceps femoris','semitendinosus','gracilis','tensor fasciae','masseter','temporalis','frontalis','orbicularis','zygomaticus',
 'buccinator','risorius','mentalis','levator labii','depressor','occipitalis','nasalis','procerus','auricular','tibialis anterior','fibularis longus','extensor digitorum longus',
 'abductor hallucis','abductor digiti minimi','flexor retinaculum','digastric','omohyoid','sternohyoid','corrugator']
DEEP = ['intercostal','transversus','transverse abdominal','psoas','iliacus','quadratus lumborum','multifidus','rotator','interspinalis','intertransversarius','semispinalis',
 'levator costarum','diaphragm','levator ani','coccygeus','iliococcygeus','pubococcygeus','puborectalis','obturator','gemellus','piriformis','gluteus minimus','subscapularis',
 'popliteus','tibialis posterior','flexor digitorum longus','flexor hallucis longus','longus colli','longus capitis','scalenus','rectus capitis','obliquus capitis','constrictor',
 'palatopharyngeus','salpingopharyngeus','stylopharyngeus','pterygoid','levator palpebrae','rectus','superior oblique','inferior oblique','pronator quadratus','supinator',
 'flexor digitorum profundus','flexor pollicis longus','interosseous','lumbrical','quadratus plantae','papillary','vocalis','thyro-arytenoid','cricoarytenoid','arytenoid',
 'tendinous arch','perineal','sphincter','serratus posterior','pectineus','adductor brevis','geniohyoid','mylohyoid','thyrohyoid','sternothyroid','stylohyoid','cricothyroid','tensor veli','levator veli','trachealis']
def tier_of(en):
    s = en
    if re.search(r'(papillary|interosse|lumbrical)', s): return 3
    for k in SUP:
        if k in s and not any(d in s for d in ('rectus capitis','superior rectus','inferior rectus','medial rectus','lateral rectus')): return 1
    for k in DEEP:
        if k in s: return 3
    return 2

# ---------------------------------------------------------------- 긴뼈 축 끝점 계산
def axis_ends(fid):
    pts = []
    for line in open(f'{RAW}/{fid}.obj'):
        if line.startswith('v '):
            _, x, y, z = line.split(); pts.append((float(x), float(y), float(z)))
    n = len(pts); c = [sum(p[i] for p in pts) / n for i in range(3)]
    cov = [[sum((p[i]-c[i])*(p[j]-c[j]) for p in pts)/n for j in range(3)] for i in range(3)]
    v = [0.1, 0.1, 1.0]
    for _ in range(40):
        w = [sum(cov[i][j]*v[j] for j in range(3)) for i in range(3)]
        nn = math.sqrt(sum(a*a for a in w)) or 1; v = [a/nn for a in w]
    if v[2] < 0: v = [-a for a in v]
    pr = sorted(sum((p[i]-c[i])*v[i] for i in range(3)) for p in pts)
    k = max(1, int(n*0.06)); lo, hi = pr[k], pr[-k]
    sel = [[],[]]
    for p in pts:
        t = sum((p[i]-c[i])*v[i] for i in range(3))
        if t <= lo: sel[0].append(p)
        elif t >= hi: sel[1].append(p)
    e = [[round(sum(q[i] for q in s)/len(s), 1) for i in range(3)] for s in sel]
    return e[1], e[0]   # top(높은 z), bottom

LONG = re.compile(r'^(left|right) (humerus|radius|ulna|femur|tibia|fibula|clavicle|scapula)$')

# ---------------------------------------------------------------- 메인
miss = 0
for p in parts:
    en = p['en']; cat = p['cat']
    # 분류 보정
    if re.search(r'sternum|xiphoid', en) and cat == 'organ': cat = 'bone'
    p.setdefault('pk', p['cat']); p['cat'] = cat
    side = side_of(en)
    ko = None; fn = None
    if cat == 'bone':
        r = bone_ko(en)
        if r: ko, fn = r
    elif cat == 'muscle':
        k = muscle_lookup(en)
        if k:
            ko, fn = M[k]
            s = re.sub(r'\b(left|right)\b ?', '', en)
            mm = re.match(r'^(.+?) (head|part) of ', s)
            if mm and (mm.group(1) + ' ' + mm.group(2)) in QUAL: ko = ko + ' ' + QUAL[mm.group(1)+' '+mm.group(2)]
            elif mm: ko = ko + ' ' + ' '.join(W.get(x, x) for x in mm.group(1).split()) + ('갈래' if mm.group(2) == 'head' else '부분')
            mh = re.search(r'of (left |right )?(hand|foot)$', s)
            if mh: ko += ' (' + ('손' if mh.group(2) == 'hand' else '발') + ')'
            mo = re.match(r'^(first|second|third|fourth) (lumbrical|dorsal interosseous|palmar interosseous|plantar interosseous)', s)
            if mo: ko = f'제{ORD[mo.group(1)]}' + ko
        p['tier'] = tier_of(en)
    elif cat == 'organ' or cat == 'other' or cat == 'lymph':
        k = lookup_simple(ORG, en)
        if k: ko, fn = ORG[k]
    elif cat == 'cns' or cat == 'nerve':
        k = lookup_simple(CNS, en)
        if k: ko, fn = CNS[k]
    if ko is None:
        ko = compose(en)
    p['ko'] = ko.strip() if (side.strip() and ko.startswith(side.strip())) else (side + ko).strip()
    if fn is None:
        fn = DESC_CAT.get(cat, '')
    p['fn'] = fn
    if LONG.match(en):
        p['ax'] = axis_ends(p['id'])

json.dump(parts, open(DATA + '/parts.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
import collections
print(collections.Counter(p['cat'] for p in parts))
print(sum(1 for p in parts if 'ax' in p), 'long bones')
for e in ['left biceps brachii','long head of left biceps brachii','left first rib','left proximal phalanx of left index finger','first thoracic vertebra','anterior cerebral artery','left anterior cerebral artery']:
    for p in parts:
        if p['en'] == e: print(e, '->', p['ko'], '|', p['fn']); break
print([ (p['en'],p['ko']) for p in parts if p['cat']=='artery'][:8])
