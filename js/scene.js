/* The picture on "This week": a calm lake and mountain that follow the time of day.
   Eight blossoms = this week's habits. Two dots on the mountain's edge = finished weeks out of 52. */
const Scene = (() => {
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, el = s => document.querySelector(s);
  const light = {bark:"#6A4A4C",pinkN:"#E892A8",pinkF:"#FFF4F1",bud:"#CF8296",core:"#C25574",tent1:"#F2B98A",tent2:"#D98E66",skin:"#EBB898",hair:"#4A3138",scarf:"#E892A8",topN:"#C9607F",topF:"#EDB95E",legN:"#7D6A8C",legF:"#4E5876"};
  const SKY = {
    morning:{...light,s1:"#B9D5E2",s2:"#DDE5E3",s3:"#F9E1D2",orb:"#FFF7E3",far:"#CBD2DA",m1:"#8EA7C0",m2:"#CFD0D8",snow:"#FDFBF6",hill:"#A9BBB0",hill2:"#EDB9C2",w1:"#D5DFE1",w2:"#9FC0CF",glint:"#FFFFFF",g1:"#93AE8C",g2:"#73936F",pine:"#587A62",flag:"#5D7590",at:[1010,112]},
    day:{...light,s1:"#9FCCE3",s2:"#C9E3EB",s3:"#EFF2E6",orb:"#FFFBEC",far:"#BCD0DA",m1:"#7C9DBE",m2:"#BED0DB",snow:"#FFFFFF",hill:"#9DBB9E",hill2:"#F0B4C1",w1:"#BEDCE6",w2:"#86B8CE",glint:"#FFFFFF",g1:"#94B883",g2:"#6F9A68",pine:"#4F7C5C",flag:"#4F6C8C",at:[1010,74]},
    sunset:{...light,bark:"#563C48",skin:"#DDA288",scarf:"#D77F95",topN:"#B3566F",topF:"#DDA052",legN:"#695674",legF:"#454966",s1:"#8C9AC2",s2:"#E3B3AB",s3:"#FAD3A2",orb:"#FFE9BE",far:"#C6A3AF",m1:"#7C7DA6",m2:"#CE9FA4",snow:"#FBE7DB",hill:"#93889C",hill2:"#DB95A4",w1:"#EDBFA2",w2:"#8A84AE",glint:"#FFE6CC",g1:"#70806F",g2:"#4E6159",pine:"#3E5049",flag:"#FFF0DF",at:[1122,250]},
    night:{s1:"#232750",s2:"#48427A",s3:"#A97C97",orb:"#FBEFCF",far:"#5E5283",m1:"#4D4A80",m2:"#7E6690",snow:"#D9D2E8",hill:"#3C3A67",hill2:"#55466F",w1:"#6F5F8D",w2:"#2F3160",glint:"#C9B4CF",g1:"#2B2C50",g2:"#1D1E3C",pine:"#1D1E3C",flag:"#F6E7D0",bark:"#1F1C38",pinkN:"#EFA3B5",pinkF:"#FFF1EC",bud:"#9A6E8C",core:"#C9607F",tent1:"#F4C07A",tent2:"#C98A5C",skin:"#C08A7C",hair:"#1B1630",scarf:"#B86C88",topN:"#8C4766",topF:"#BC8A54",legN:"#4A4063",legF:"#2C3054",at:[1010,112]}
  };
  const BUDS = {Naura:[[-430,118],[-372,70],[-306,128],[-232,32]], Farrel:[[-196,58],[-164,100],[-72,88],[-26,58]]};
  const STARS = [[90,150,1.6],[210,210,1.2],[330,176,1.8],[470,60,1.4],[560,150,1.8],[640,40,1.3],[700,118,1.5],[800,70,1.9],[910,36,1.3],[930,130,1.5],[1100,210,1.5],[1180,250,1.2],[1330,230,1.7],[1480,250,1.4],[1540,200,1.3]];
  const MT = "M430 356 C600 332 700 254 792 180 Q806 171 822 173 H858 Q873 171 886 182 C975 254 1080 334 1260 356 Z";
  const PETAL = "M0 -1 C-7 -5 -11 -14 -6 -20 C-4 -22 -2 -21 0 -19 C2 -21 4 -22 6 -20 C11 -14 7 -5 0 -1Z";
  const v = n => `var(--${n})`, stop = (o,n) => `<stop offset="${o}" style="stop-color:${v(n)}"/>`, grad = (id,...s) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${s.join("")}</linearGradient>`;
  const flower = (p,i) => { const [x,y] = BUDS[p][i];
    return `<g id="bud${p}${i}" transform="translate(${x} ${y}) rotate(${(i*31+(p==="Naura"?0:13))%40-20})"><path class="bud" d="M0 -8 C6 -3 5 6 0 9 C-5 6 -6 -3 0 -8Z" fill="${v("bud")}"/><g class="bloom" fill="${v(p==="Naura"?"pinkN":"pinkF")}">${[0,72,144,216,288].map(r => `<path transform="rotate(${r})" d="${PETAL}"/>`).join("")}<circle r="3.4" fill="${v("core")}"/></g></g>`; };
  /* two people on the bank, seen from behind, turned a little towards the mountain; Naura wears a headscarf */
  const arm = (d,c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="8.5" stroke-linecap="round"/>`;
  const FARREL = `<path d="M-18 -14 C-32 -19 -42 -12 -42 -5 C-42 2 -30 2 -18 2 H20 C30 2 50 3 58 -3 C60 -9 46 -15 20 -14Z" fill="${v("legF")}"/><path d="M-4 -74 h12 L9 -60 L2 -56 L-5 -60Z" fill="${v("skin")}"/><path d="M-5 -62 Q2 -57 9 -64 C18 -61 25 -57 26 -47 C26 -36 21 -22 20 -6 L-17 -3 C-17 -20 -24 -32 -24 -43 C-24 -54 -16 -59 -5 -62Z" fill="${v("topF")}"/>
    <g transform="translate(0 4)"><path d="M-9 -82 C-13 -95 -6 -103 3 -103 C13 -104 19 -97 18 -88 C18 -85 19 -83 18 -81 C17 -74 12 -70 5 -70 C-3 -70 -7 -75 -9 -82Z" fill="${v("skin")}"/><path d="M-9 -82 C-13 -95 -6 -103 3 -103 C13 -104 19 -97 18 -89 C14 -88 13 -84 12 -79 C9 -74 -4 -73 -7 -77Z" fill="${v("hair")}"/><ellipse cx="-9" cy="-83" rx="2.8" ry="4.2" fill="${v("skin")}"/></g>
    <circle cx="38" cy="-4" r="5" fill="${v("skin")}"/><path d="M19 -46 C26 -36 29 -22 31 -8" fill="none" stroke="#3C1E32" stroke-opacity=".14" stroke-width="3"/>${arm("M21 -50 C29 -38 34 -24 37 -9",v("topF"))}`;
  const NAURA = `<path d="M-16 -14 C-32 -20 -44 -12 -43 -5 C-42 2 -30 2 -18 2 H18 C30 2 40 1 40 -5 C39 -12 28 -17 16 -14Z" fill="${v("legN")}"/><path d="M-15 -50 C-20 -36 -18 -18 -18 -2 L20 -4 C19 -20 20 -36 18 -50Z" fill="${v("topN")}"/><path d="M-13 -78 C-14 -91 -6 -98 3 -98 C13 -98 19 -91 19 -79 C20 -70 24 -62 27 -54 C31 -44 32 -36 31 -27 C22 -21 12 -18 2 -14 C-8 -18 -18 -21 -27 -26 C-28 -36 -27 -45 -22 -54 C-18 -62 -14 -69 -13 -78Z" fill="${v("scarf")}"/><path d="M-9 -62 C-4 -50 0 -36 2 -18 M13 -62 C11 -50 7 -36 4 -20" fill="none" stroke="${v("topN")}" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>`;
  let shown = null, anim = 0, narrow = null, edge;
  function draw(){
    const sm = innerWidth < 760; if(sm===narrow) return; narrow = sm; const art = el("#art");
    art.setAttribute("viewBox", sm ? "520 0 640 520" : "0 0 1600 520"); art.setAttribute("preserveAspectRatio","xMidYMid slice");
    art.innerHTML = `<defs>${grad("sky",stop(0,"s1"),stop(.6,"s2"),stop(1,"s3"))}${grad("mt",stop(0,"m1"),stop(1,"m2"))}${grad("lake",stop(0,"w1"),stop(1,"w2"))}${grad("grass",stop(0,"g1"),stop(1,"g2"))}<radialGradient id="glow"><stop offset="0" stop-color="#FFD9A0" stop-opacity=".5"/><stop offset=".45" stop-color="#FFD9A0" stop-opacity=".16"/><stop offset="1" stop-color="#FFD9A0" stop-opacity="0"/></radialGradient><clipPath id="mc"><path d="${MT}"/></clipPath></defs>
      <rect width="1600" height="360" fill="url(#sky)"/><g id="stars" fill="#FFF6DF">${STARS.map(([x,y,r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g>
      <circle id="orb" r="27" fill="${v("orb")}"/>
      <path d="M0 356 V306 C110 282 210 300 330 312 C470 326 560 318 700 330 C900 344 1060 322 1210 306 C1350 290 1480 296 1600 280 V356Z" fill="${v("far")}"/>
      <path d="${MT}" fill="url(#mt)"/><path clip-path="url(#mc)" d="M700 150 H980 V236 C950 226 934 220 916 230 C900 240 894 256 876 250 C860 243 858 230 844 233 C828 238 826 258 808 253 C792 247 790 234 774 238 C756 243 740 232 700 246Z" fill="${v("snow")}"/>
      <path d="M842 174 V150" stroke="${v("flag")}" stroke-width="2.4" stroke-linecap="round"/><path d="M843 150 L861 156 L843 162Z" fill="#D9738D"/>
      <path d="M0 360 V330 C90 308 190 322 300 338 C360 346 420 352 480 354 V360Z M1600 360 V318 C1500 306 1400 322 1290 342 C1240 350 1200 354 1150 354 V360Z" fill="${v("hill")}"/>
      <path d="M1330 352 c0 -16 10 -24 22 -24 c10 0 18 6 20 14 c12 -6 28 0 28 12z M1440 352 c2 -20 16 -30 32 -28 c10 2 18 8 20 16 c14 -4 26 2 26 12z M196 352 c0 -14 10 -22 22 -20 c10 2 16 8 17 14 c12 -4 22 0 22 8z" fill="${v("hill2")}"/>
      <rect y="354" width="1600" height="166" fill="url(#lake)"/><path d="M470 354 C620 372 710 410 792 450 Q838 462 886 450 C970 410 1070 372 1220 354Z" fill="${v("m1")}" opacity=".13"/>
      <path class="glint" d="M620 384 h96 M900 398 h130 M730 424 h70 M1090 378 h60 M1010 440 h88 M560 406 h40 M1260 392 h70" stroke="${v("glint")}" stroke-width="2" stroke-linecap="round" opacity=".65"/>
      <path d="M1600 520 V462 C1500 452 1390 478 1260 520Z" fill="url(#grass)"/><path d="M1548 464 l-16 0 l10 -20 l-7 0 l9 -20 l-5 0 l9 -24 l9 24 l-5 0 l9 20 l-7 0 l10 20z" fill="${v("pine")}"/>
      <g transform="translate(${sm?"372 6":"0 0"})"><path d="M0 520 V432 C130 404 290 414 430 448 C560 480 690 506 830 520Z" fill="url(#grass)"/>
        <path d="M70 424 l-20 0 l12 -24 l-8 0 l11 -24 l-6 0 l11 -28 l11 28 l-6 0 l11 24 l-8 0 l12 24z M122 420 l-15 0 l9 -18 l-6 0 l8 -18 l-4 0 l8 -22 l8 22 l-4 0 l8 18 l-6 0 l9 18z" fill="${v("pine")}"/>
        <circle id="fire" cx="330" cy="424" r="110" fill="url(#glow)"/><path d="M196 430 L240 376 L262 434Z" fill="${v("tent1")}"/><path d="M240 376 L296 432 L262 434Z" fill="${v("tent2")}"/><path d="M330 440 c-9 -8 -5 -15 0 -22 c5 7 9 14 0 22z" fill="#F2A25C"/>
        <g transform="translate(372 449) rotate(5) scale(.56)"><g transform="translate(58 -3)">${FARREL}</g>${NAURA}</g></g>
      <circle id="hikeFarrel" r="7.5" fill="#F0BE62" stroke="#FFFDF8" stroke-width="2.4"/><circle id="hikeNaura" r="7.5" fill="#C9557A" stroke="#FFFDF8" stroke-width="2.4"/>
      <g transform="translate(${sm?"1166 34) scale(.72":"1600 14"})"><path d="M10 20 C-80 24 -170 52 -250 74 S-380 106 -430 118" stroke="${v("bark")}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-356 101 C-366 92 -370 84 -372 74 M-286 84 C-292 100 -300 112 -306 124 M-214 64 C-222 54 -228 46 -232 36 M-150 46 C-152 64 -158 82 -164 96 M-84 31 C-78 50 -74 64 -72 82 M-30 23 C-28 32 -26 44 -26 54" stroke="${v("bark")}" stroke-width="3.4" fill="none" stroke-linecap="round"/>${Object.keys(BUDS).map(p => BUDS[p].map((_,i) => flower(p,i)).join("")).join("")}</g>`;
    edge = document.createElementNS("http://www.w3.org/2000/svg","path"); edge.setAttribute("d","M430 356 C600 332 700 254 792 180 Q806 171 842 173");
    if(shown) place(); if(time) sky(time);
  }
  let time = null;
  function sky(t){ time = t; draw(); const c = SKY[t], art = el("#art"); for(const k in c) if(k!=="at") art.style.setProperty("--"+k,c[k]);
    el("#orb").setAttribute("transform",`translate(${c.at.join(" ")})`); el("#stars").style.opacity = t==="night" ? 1 : 0; el("#fire").style.opacity = t==="night" || t==="sunset" ? 1 : 0; }
  /* step 0 starts where the edge leaves the hills, step 52 is the flag */
  function place(){ const L = edge.getTotalLength(), near = Math.abs(shown.Naura-shown.Farrel)<1.6; for(const p in shown){ const s = Math.max(0,Math.min(52,shown[p]+(near ? (p==="Naura"?.8:-.8)+(shown[p]<1?.8:shown[p]>51?-.8:0) : 0))), q = edge.getPointAtLength(L*((narrow?.42:.2)+(narrow?.58:.8)*s/52)); el("#hike"+p).setAttribute("transform",`translate(${q.x} ${q.y})`); } }
  function update(open, steps){
    draw();
    for(const p in open) open[p].forEach((x,i) => el(`#bud${p}${i}`).classList.toggle("open",x));
    const from = shown, id = ++anim, t0 = performance.now(); if(calm || !from){ shown = {...steps}; return place(); }
    const f = t => { if(id!==anim) return; const u = Math.min(1,(t-t0)/1300), e = u*u*(3-2*u); shown = Object.fromEntries(Object.keys(steps).map(p => [p,from[p]+(steps[p]-from[p])*e])); place(); if(u<1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  function petals(n){ if(calm) return; for(let i=0;i<n;i++){ const e = document.createElement("span"); e.className = "petal"; e.style.cssText = `right:${4+Math.random()*22}%;top:${50+Math.random()*60}px;animation-duration:${4+Math.random()*2}s;animation-delay:${.4+i*.5}s`; el("#petals").append(e); setTimeout(() => e.remove(),9000); } }
  addEventListener("resize", draw);
  return {update, petals, sky};
})();
