(() => {
  'use strict';
  const root=document.documentElement;
  const track=document.querySelector('.story-track');
  const stage=track.querySelector('.picture');
  const cue=track.querySelector('.cue');
  const chapters=[...track.querySelectorAll('section')];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const portrait=matchMedia('(max-aspect-ratio:11/10)');
  const originals=chapters.map(c=>c.querySelector('img'));
  // Consecutive poses only. 4 is the original full-size painting.
  const poses=[[0,1,4,2,3],[4,0,1,2,3],[0,1,4,2,3],[0,1,4,2,3],
    [0,1,2,4,3],[0,1,2,4,3],[0,1,4,2,3],[0,1,2,3,4]];
  const focus=[.56,.5,.5,.44,.39,.55,.55,.66];
  const centres=[0,1,2,3.25,4.35,5.6,7,8.35];
  const span=centres.at(-1);
  const clamp=x=>Math.min(1,Math.max(0,x));
  function smooth(x){x=clamp(x);return x*x*(3-2*x)}
  let enabled=false, frame=0, width,height,limit;
  const layers=[0,1].map(()=>{
    const shot=document.createElement('div');
    shot.className='shot';
    const surfaces=['bed','painting'].map(name=>{
      const box=document.createElement('div');
      box.className=name;
      const exposure=document.createElement('div');
      exposure.className='exposure';
      const img=new Image();
      img.alt='';
      exposure.append(img);
      box.append(exposure);
      shot.append(box);
      return {exposure,img};
    });
    stage.append(shot);
    return {shot,surfaces};
  });
  function paint(layer,i,u,alpha){
    // Hold each exposure for a fixed scroll distance. The camera stays continuous.
    const n=poses[i].length;
    const pose=poses[i][Math.min(n-1,Math.floor(smooth((u-.10)/.74)*n))];
    const small=portrait.matches;
    const key=[i,pose,width,height].join('/');
    layer.shot.style.opacity=alpha;
    layer.shot.style.zIndex=i;
    layer.shot.classList.toggle("final-shot",i===7);
    if(layer.key!==key){
      layer.key=key;
      const src=pose===4?originals[i].src:strips[i].src;
      layer.surfaces.forEach(({img,exposure},j)=>{
        if(img.src!==src)img.src=src;
        img.className=pose===4?'':'strip';
        img.style.left=pose===4?'0':-(pose%2)*100+'%';
        img.style.top=pose===4?'0':-Math.floor(pose/2)*100+'%';
        const ratio=1.777;
        let w,h,x,y;
        if(!j&&small){
          w=Math.max(width,height*ratio)*1.1; h=w/ratio;
          x=(width*1.08-w)/2; y=(height*1.08-h)/2;
        }else if(small){
          // Keep both the face and the prop inside the portrait crop.
          w=Math.max(width*1.04,Math.min(height*.56*ratio,width*(i===7?1.39:i===4?1.36:1.76)));
          h=w/ratio;
          x=Math.min(0,Math.max(width-w,width*.5-w*(1-focus[i])));
          y=height*.31-h*.5;
        }else{
          w=Math.max(width,height*ratio);h=w/ratio;
          x=i===4?width-w:Math.min(0,Math.max(width-w,width*.68-w*(1-focus[i])));
          y=(height-h)*.28;
        }
        Object.assign(exposure.style,{width:w+'px',height:h+'px',left:x+'px',top:y+'px'});
      });
    }
    const zoom=1.018+.035*smooth(u);
    if(!small)layer.surfaces[0].exposure.style.transform='scale('+(-zoom)+','+zoom+')';
    layer.surfaces[1].exposure.style.transform='scale('+(-zoom)+','+zoom+')';
  }
  function render(){
    frame=0;
    if(!enabled)return;
    const p=clamp(scrollY/limit)*span;
    const i=Math.max(0,centres.findLastIndex(c=>c<=p));
    const gap=(centres[i+1]??span+1)-centres[i];
    const phase=(p-centres[i])/gap;
    const mix=smooth((phase-.38)/.24);
    const active=mix<.5?i:i+1;
    stage.style.setProperty('--ending',i===7?1:i===6?mix:0);
    function draw(k,opacity){
      const start=k?(centres[k-1]+centres[k])/2:0;
      const end=k===7?span:(centres[k]+centres[k+1])/2;
      const layer=layers[k%2];
      layer.shot.style.display='block';
      paint(layer,k,clamp((p-start)/(end-start)),opacity);
    }
    if(mix<1)draw(i,1);
    if(mix>0)draw(i+1,mix);
    if(mix===0||mix===1)layers[1-active%2].shot.style.display='none';
    chapters.forEach((section,k)=>{
      const on=k===active;
      section.inert=!on;
      section.classList.toggle('active',on);
      section.style.visibility=on?'visible':'hidden';
      if(!on)return;
      const fade=smooth(Math.abs(phase-.5)/.105);
      section.style.opacity=.92+.08*fade;
      const rise=phase>=.5?1-smooth((phase-.5)/.15):0;
      section.style.transform='translateY('+(rise*14)+'px)';
      section.querySelector('.story-copy').style.transform='translateY('+(rise*9)+'px)';
    });
    cue.style.opacity=1-smooth(p/.24);
  }
  function request(){if(!frame)frame=requestAnimationFrame(render)}
  function layout(){
    root.classList.add('film');
    width=stage.clientWidth;height=stage.clientHeight;
    const tooTall=chapters.some(c=>{
      const box=c.getBoundingClientRect();
      return box.bottom>height-12 || box.top<document.querySelector('header').offsetHeight+8;
    });
    enabled=!reduce.matches&&!tooTall;
    root.classList.toggle('film',enabled);
    if(!enabled){
      chapters.forEach(c=>{c.inert=false;c.removeAttribute('style');c.querySelector('.story-copy').removeAttribute('style')});
      return;
    }
    limit=Math.max(1,root.scrollHeight-innerHeight);
    request();
  }
  function follow(){
    const i=chapters.findIndex(c=>'#'+c.id===location.hash);
    if(enabled&&i>=0){
      scrollTo(0,Math.round(limit*centres[i]/span));
      render();chapters[i].focus({preventScroll:true});
    }
  }
  const strips=chapters.map((_,i)=>{const im=new Image();im.src='motion/'+i+'.webp';return im});
  function init(){
    layout();follow();
    addEventListener('scroll',request,{passive:true});
    addEventListener('resize',layout);
    reduce.addEventListener('change',layout);
    document.fonts.ready.then(layout);
    document.querySelectorAll('nav a').forEach(a=>a.onclick=e=>{
      if(!enabled||e.metaKey||e.ctrlKey)return;
      e.preventDefault();history.pushState(null,'',a.hash);follow();
    });
    addEventListener('popstate',follow);
  }
  Promise.all([...strips,...originals].map(img=>img.decode())).then(init).catch(()=>{});
})();
