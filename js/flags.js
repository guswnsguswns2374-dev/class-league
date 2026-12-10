/* ===========================================================
   국기 퀴즈 🏳️ — 국기를 보고 나라 이름 맞히기
   국기 그림: flag-icons (MIT License, © 2013 Panayiotis Lipiridis)
   https://github.com/lipis/flag-icons  · img/flags/LICENSE 참고
   문제 방식은 초성퀴즈와 같아요 (같은 문제, 먼저 맞히면 1점, 기록은 quiz/)
   =========================================================== */
const FLAG_REGION = { as: '아시아', eu: '유럽', af: '아프리카', na: '북·중앙아메리카', sa: '남아메리카', oc: '오세아니아' };

/* 코드|나라 이름|다른 이름(쉼표)|난이도(1 쉬움 · 2 보통 · 3 어려움)|대륙
   똑같이 생긴 국기(인도네시아·모나코, 루마니아·차드)는 헷갈리지 않게 하나만 넣었어요 */
const FLAG_DATA = `
kr|대한민국|한국,남한|1|as
jp|일본||1|as
cn|중국|중화인민공화국|1|as
vn|베트남||1|as
th|태국|타이|1|as
ph|필리핀||1|as
in|인도||1|as
tr|튀르키예|터키|1|as
mn|몽골||1|as
sg|싱가포르||1|as
id|인도네시아||1|as
kp|북한|조선민주주의인민공화국|2|as
my|말레이시아||2|as
sa|사우디아라비아|사우디|2|as
ae|아랍에미리트|아랍에미레이트,UAE|2|as
qa|카타르||2|as
il|이스라엘||2|as
ir|이란||2|as
pk|파키스탄||2|as
np|네팔||2|as
kh|캄보디아||2|as
la|라오스||3|as
mm|미얀마||3|as
bd|방글라데시||3|as
bt|부탄||3|as
lk|스리랑카||3|as
mv|몰디브||3|as
bn|브루나이||3|as
tl|동티모르||3|as
kz|카자흐스탄||3|as
uz|우즈베키스탄||3|as
kg|키르기스스탄||3|as
tj|타지키스탄||3|as
tm|투르크메니스탄||3|as
af|아프가니스탄||3|as
iq|이라크||3|as
kw|쿠웨이트||3|as
bh|바레인||3|as
om|오만||3|as
ye|예멘||3|as
jo|요르단||3|as
sy|시리아||3|as
lb|레바논||3|as
cy|키프로스|사이프러스|3|as
ge|조지아|그루지야|3|as
am|아르메니아||3|as
az|아제르바이잔||3|as
gb|영국||1|eu
fr|프랑스||1|eu
de|독일||1|eu
it|이탈리아||1|eu
es|스페인|에스파냐|1|eu
ch|스위스||1|eu
ru|러시아||1|eu
gr|그리스||1|eu
se|스웨덴||1|eu
nl|네덜란드||1|eu
pt|포르투갈||2|eu
be|벨기에||2|eu
at|오스트리아||2|eu
no|노르웨이||2|eu
fi|핀란드||2|eu
dk|덴마크||2|eu
ie|아일랜드||2|eu
pl|폴란드||2|eu
cz|체코||2|eu
ua|우크라이나||2|eu
hr|크로아티아||2|eu
is|아이슬란드||3|eu
sk|슬로바키아||3|eu
hu|헝가리||3|eu
ro|루마니아||3|eu
bg|불가리아||3|eu
by|벨라루스||3|eu
md|몰도바||3|eu
lt|리투아니아||3|eu
lv|라트비아||3|eu
ee|에스토니아||3|eu
si|슬로베니아||3|eu
rs|세르비아||3|eu
ba|보스니아헤르체고비나|보스니아|3|eu
me|몬테네그로||3|eu
mk|북마케도니아|마케도니아|3|eu
al|알바니아||3|eu
lu|룩셈부르크||3|eu
li|리히텐슈타인||3|eu
ad|안도라||3|eu
sm|산마리노||3|eu
mt|몰타||3|eu
va|바티칸|바티칸시국|3|eu
us|미국|미합중국|1|na
ca|캐나다||1|na
mx|멕시코||1|na
cu|쿠바||2|na
jm|자메이카||2|na
pa|파나마||3|na
cr|코스타리카||3|na
gt|과테말라||3|na
hn|온두라스||3|na
sv|엘살바도르||3|na
ni|니카라과||3|na
bz|벨리즈||3|na
ht|아이티||3|na
do|도미니카공화국||3|na
dm|도미니카연방||3|na
bs|바하마||3|na
bb|바베이도스||3|na
tt|트리니다드토바고||3|na
gd|그레나다||3|na
lc|세인트루시아||3|na
vc|세인트빈센트그레나딘||3|na
kn|세인트키츠네비스||3|na
ag|앤티가바부다||3|na
br|브라질||1|sa
ar|아르헨티나||1|sa
cl|칠레||2|sa
co|콜롬비아||2|sa
pe|페루||2|sa
uy|우루과이||2|sa
ve|베네수엘라||3|sa
ec|에콰도르||3|sa
bo|볼리비아||3|sa
py|파라과이||3|sa
gy|가이아나||3|sa
sr|수리남||3|sa
au|호주|오스트레일리아|1|oc
nz|뉴질랜드||2|oc
fj|피지||3|oc
pg|파푸아뉴기니||3|oc
ws|사모아||3|oc
to|통가||3|oc
vu|바누아투||3|oc
sb|솔로몬제도||3|oc
ki|키리바시||3|oc
tv|투발루||3|oc
nr|나우루||3|oc
pw|팔라우||3|oc
mh|마셜제도||3|oc
fm|미크로네시아||3|oc
eg|이집트||1|af
za|남아프리카공화국|남아공|2|af
ke|케냐||2|af
gh|가나||2|af
ma|모로코||2|af
ng|나이지리아||2|af
et|에티오피아||3|af
dz|알제리||3|af
tn|튀니지||3|af
ly|리비아||3|af
sd|수단||3|af
ss|남수단||3|af
sn|세네갈||3|af
ci|코트디부아르|아이보리코스트|3|af
cm|카메룬||3|af
cd|콩고민주공화국|민주콩고|3|af
cg|콩고공화국|콩고|3|af
tz|탄자니아||3|af
ug|우간다||3|af
rw|르완다||3|af
mg|마다가스카르||3|af
zw|짐바브웨||3|af
zm|잠비아||3|af
mz|모잠비크||3|af
ao|앙골라||3|af
na|나미비아||3|af
bw|보츠와나||3|af
ml|말리||3|af
ne|니제르||3|af
so|소말리아||3|af
bj|베냉||3|af
bf|부르키나파소||3|af
bi|부룬디||3|af
cv|카보베르데||3|af
cf|중앙아프리카공화국||3|af
km|코모로||3|af
dj|지부티||3|af
gq|적도기니||3|af
er|에리트레아||3|af
sz|에스와티니|스와질란드|3|af
ga|가봉||3|af
gm|감비아||3|af
gn|기니||3|af
gw|기니비사우||3|af
ls|레소토||3|af
lr|라이베리아||3|af
mw|말라위||3|af
mr|모리타니||3|af
mu|모리셔스||3|af
st|상투메프린시페||3|af
sc|세이셸||3|af
sl|시에라리온||3|af
tg|토고||3|af
`;
const FLAGS = FLAG_DATA.trim().split('\n').map((line) => {
  const [c, n, alts, t, r] = line.split('|');
  return { c, n, alts: alts ? alts.split(',') : [], t: Number(t), r };
});
function flagSrc(c) { return `img/flags/${c}.svg`; }
function flagNorm(s) { return String(s || '').replace(/[\s·.\-]/g, '').toLowerCase(); }

/** 한 경기의 문제: 쉬움 50% · 보통 35% · 어려움 15%를 섞어서 (같은 seed → 같은 문제) */
function flagQuestions(seed, count) {
  const rnd = mulberry32(seed);
  const pick = (arr, n) => {
    const pool = [...arr], out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  };
  const n1 = Math.round(count * 0.5), n2 = Math.round(count * 0.35), n3 = count - n1 - n2;
  const chosen = [
    ...pick(FLAGS.filter((f) => f.t === 1), n1),
    ...pick(FLAGS.filter((f) => f.t === 2), n2),
    ...pick(FLAGS.filter((f) => f.t === 3), n3),
  ];
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  return chosen.map((f) => ({ w: f.n, cho: chosungOf(f.n), cat: FLAG_REGION[f.r], flag: f.c, alts: f.alts, tier: f.t }));
}
function flagCorrect(answer, q) {
  const a = flagNorm(answer);
  return !!a && [q.w, ...(q.alts || [])].some((x) => flagNorm(x) === a);
}
