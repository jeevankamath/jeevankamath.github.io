(() => {
  'use strict';
  const root=document.documentElement, canvas=document.querySelector('canvas');
  const ctx=canvas.getContext('2d'), chapters=[...document.querySelectorAll('section')];
  const reader=document.querySelector('.reader'), play=document.querySelector('#play'), seek=document.querySelector('input');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  if(!ctx||reduced.matches||innerHeight<340)return;
  const original=chapters.map(c=>c.querySelector('img'));
  const strips=chapters.map((c,i)=>{const img=new Image();img.src='motion/'+i+'.webp';return img});
  const starts=[0,61,100,174,230,299,386,467,540];
  // Exposure sheets at 12 ticks a second. 4 denotes the full-resolution original.
  const keys=[
    [[0,0],[10,1],[15,4],[21,2],[26,3],[38,2],[41,3]],
    [[0,4],[7,0],[10,1],[14,2],[17,3],[20,2],[24,3],[28,2],[31,0],[34,4]],
    [[0,0],[10,1],[15,0],[19,1],[24,0],[30,4],[36,2],[41,3],[59,2],[64,3]],
    [[0,0],[10,1],[17,4],[24,2],[33,3],[43,2],[46,3]],
    [[0,0],[12,1],[16,2],[20,4],[36,3],[50,4]],
    [[0,0],[19,1],[24,2],[27,4],[30,3],[39,0],[51,1],[56,2],[60,3],[73,0]],
    [[0,0],[14,1],[19,4],[33,2],[39,0],[43,2],[48,0],[54,2],[60,3]],
    [[0,0],[13,1],[20,2],[24,3],[32,4],[44,3],[47,4],[54,3],[57,4]]
  ];
  const clamp=x=>Math.max(0,Math.min(1,x));
  let now=0,playing=true,last=0,drawn=-1,index=-1,w,h,expected=-1,raf;
  const captions=chapters.map(c=>[...c.querySelectorAll('h1,h2,p')].map((el,line)=>{
    const words=el.textContent.trim().split(' ');el.replaceChildren();
    return words.map((text,i)=>{
      const span=document.createElement(!line&&i===words.length-1?'em':'span');
      span.className='word';span.textContent=text;el.append(span,' ');return span;
    })
  }));
  function size(){
    const ratio=Math.min(devicePixelRatio,2,2300/innerWidth);
    w=canvas.width=Math.round(canvas.clientWidth*ratio);
    h=canvas.height=Math.round(canvas.clientHeight*ratio);
    drawn=-1;
  }
  function paint(i,t,d){
    const key=keys[i].filter(k=>k[0]<=t).at(-1);
    const sheet=key[1]!==4 && strips[i].naturalWidth;
    const img=sheet?strips[i]:original[i];
    if(!img.naturalWidth)return;
    const sw=img.naturalWidth/(sheet?2:1),sh=img.naturalHeight/(sheet?2:1);
    const sx=sheet?sw*(key[1]%2):0, sy=sheet?sh*Math.floor(key[1]/2):0;
    const portrait=w<=h, area=portrait?h*.9:h;
    // Camera follows the action, especially on the narrow portrait crop.
    const anchor=[.57,.50,.51,.48,.52,.57,.57,.62][i];
    let focus=anchor;
    if(portrait){
      if(i===0)focus=.44+.19*clamp((t-6)/31);
      if(i===3)focus=.31+.16*clamp((t-18)/16);
      if(i===4)focus=.35+.21*clamp(t/20);
      if(i===6)focus=.43+.31*clamp((t-28)/30);
      if(i===7)focus=.44+.42*clamp((t-9)/23);
    }
    const zoom=1.024+.055*t/d+(i===0?.32*clamp((t-d+9)/9):0);
    const scale=Math.max(w/sw,area/sh)*zoom;
    const dw=sw*scale,dh=sh*scale;
    const x=Math.min(0,Math.max(w-dw,w*.5-dw*focus));
    const y=(area-dh)*.34;
    ctx.fillStyle='#111318';ctx.fillRect(0,0,w,h);
    ctx.drawImage(img,sx+3,sy+3,sw-6,sh-6,x,y,dw,dh);
    const shade=ctx.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#0f0c0944');shade.addColorStop(.24,'#110d0a00');
    shade.addColorStop(portrait?.40:.47,'#10131800');
    if(portrait)shade.addColorStop(.64,'#0c0b10bc');
    shade.addColorStop(portrait?.90:.85,portrait?'#111318':'#0c0d11db');
    shade.addColorStop(1,portrait?'#111318':'#090c10f5');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    // Hand-inked emphasis marks anchored to the prop at each action beat.
    const [px,py,hit]=[[.74,.35,26],[.51,.21,11],[.58,.56,41],[.46,.47,33],[.66,.56,18],[.61,.17,t<45?24:56],[.77,.52,60],[.91,.45,32]][i];
    const age=t-hit;
    if(age>=0&&age<11){
      ctx.save();ctx.translate(x+dw*px,y+dh*py);
      ctx.strokeStyle='#ffe29b';ctx.lineCap='round';ctx.lineWidth=Math.max(3,dw*.0036);
      for(let j=0;j<6;j++){
        const a=-2.6+j*.39+Math.sin(t+j)*.04;
        const r=dh*(.08+age*.007),end=r+dh*.07*Math.sin(Math.PI*(age+1)/12);
        ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*end,Math.sin(a)*end);ctx.stroke();
      }
      ctx.restore();
    }
    // A torn paper edge sweeps across cuts, independent of playback direction.
    const phase=t<4&&i>0?t+4:t>=d-4&&i<7?t-d+4:-1;
    if(phase>=0 && playing){
      ctx.fillStyle='#ffedca';ctx.beginPath();
      for(let j=0;j<=32;j++){
        const v=j/32,edge=(phase-4)*.32+Math.sin(j*9)*.015+.09*(v-.5);
        ctx.lineTo(w*(phase<4?1+edge:edge-.07),h*v);
      }
      ctx.lineTo(phase<4?w:0,h);ctx.lineTo(phase<4?w:0,0);ctx.fill();
    }
  }
  function render(){
    const f=Math.min(540,Math.floor(now));if(f===drawn)return;
    drawn=f;
    const i=Math.min(7,starts.findLastIndex(s=>s<=f)),t=f-starts[i],d=starts[i+1]-starts[i];
    if(i!==index){
      chapters.forEach((c,k)=>{c.classList.toggle('on',i===k);c.inert=i!==k});
      index=i;
    }
    paint(i,t,d);
    captions[i].forEach((words,line)=>words.forEach((el,j)=>{
      const enter=!playing?-3:(line?Math.min(16,d*.26):0)+j*(line?1.05:1.6);
      el.style.visibility=t>=enter?'visible':'hidden';
      el.style.transform='translateY('+Math.max(0,Math.ceil(enter+2-t))*3+'px)';
    }));
    if(i===7)document.querySelector('.hello').style.visibility=(!playing||t>=32)?'visible':'hidden';
    seek.value=f;seek.style.setProperty('--played',f/5.4+'%');
    seek.setAttribute('aria-valuetext',Math.floor(f/12)+' seconds of 45');
  }
  function syncScroll(){
    expected=Math.round(now/540*(document.documentElement.scrollHeight-innerHeight));
    scrollTo(0,expected);
  }
  function tick(ts){
    if(!playing)return;
    if(last && (strips[index].naturalWidth || strips[index].complete) && original[index].naturalWidth)now=Math.min(540,now+Math.min(150,ts-last)*.012);
    last=ts;
    if(Math.floor(now)!==drawn){render();syncScroll()}
    if(now>=540)run(false);else raf=requestAnimationFrame(tick);
  }
  function run(on){
    cancelAnimationFrame(raf);playing=on;last=0;drawn=-1;render();
    play.textContent=on?'Ⅱ':now>=540?'↻':'▶';
    play.setAttribute('aria-label',on?'Pause film':now>=540?'Replay film':'Play film');
    if(on)raf=requestAnimationFrame(tick);
  }
  function jump(f){now=Math.max(0,Math.min(540,f));run(false);render();syncScroll()}
  function toggle(){if(now>=540)jump(0);run(!playing)}
  function init(){
    root.classList.add('film');reader.hidden=false;size();
    play.onclick=toggle;
    seek.oninput=()=>jump(+seek.value);
    window.addEventListener('scroll',()=>{
      if(Math.abs(scrollY-expected)<=1)return;
      now=540*clamp(scrollY/(root.scrollHeight-innerHeight));expected=scrollY;
      run(false);render();
    },{passive:true});
    window.addEventListener('resize',()=>{size();render();syncScroll()});
    document.addEventListener('keydown',e=>{
      if(e.target.closest('a,input,button'))return;
      if(e.key===' '){e.preventDefault();toggle()}
      if(e.key==='ArrowRight')jump(now+24);
      if(e.key==='ArrowLeft')jump(now-24);
    });
    function hash(){
      const i=chapters.findIndex(c=>'#'+c.id===location.hash);
      if(i<0)return false;
      jump(i===7?540:starts[i]+Math.floor((starts[i+1]-starts[i])*.74));
      chapters[i].focus({preventScroll:true});return true;
    }
    document.querySelectorAll('nav a').forEach(a=>a.onclick=e=>{
      if(e.metaKey||e.ctrlKey)return;
      e.preventDefault();history.pushState(null,'',a.hash);hash();
    });
    addEventListener('popstate',()=>{if(!hash())jump(0)});
    if(!hash()){render();syncScroll();run(true)}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)run(false)});
    reduced.addEventListener('change',()=>location.reload());
  }
  Promise.all([strips[0].decode(),original[0].decode()]).then(init).catch(()=>{});
  for(const image of [...strips,...original]) image.addEventListener('error',()=>{
    if(root.classList.contains('film')){
      run(false);
      root.classList.remove('film');
      reader.hidden=true;
      chapters.forEach(c=>c.inert=false);
    }
  });
})();
