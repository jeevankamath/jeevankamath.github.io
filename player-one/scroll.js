(function () {
  "use strict";
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  const track = document.querySelector("[data-story-track]");
  const chapters = Array.from(track.querySelectorAll("[data-scene-text]"));
  const reader = track.querySelector(".reader");
  const [back,next] = reader.querySelectorAll("button");
  const rail = reader.querySelector("i");
  const root = document.documentElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const stacked = matchMedia("(max-width:900px),(max-aspect-ratio:1/1)");
  const stops = [0,28,65,132,177,237,321,400];
  const boundaries = [0,18,43,104,155,206,280,366];
  let current = -1, tl;
  function showChapter(time) {
    const index = boundaries.filter(at=>time>=at).length-1;
    rail.style.transform = "scaleX("+(0.125+time/400*0.875)+")";
    if (index === current) return;
    current = index;
    chapters.forEach((section,i)=>section.inert=i!==index);
    reader.querySelector("output").textContent = "0"+(index+1)+" / 08";
    back.disabled = index===0;
    next.disabled = index===7;
    reader.querySelector(".cue").textContent=index===7?"Game saved":"Scroll to explore ↓";
  }
  function go(index,focus=false) {
    if (!tl || index<0 || index>=chapters.length) return;
    const trigger=tl.scrollTrigger;
    window.scrollTo(0,trigger.start+(trigger.end-trigger.start)*stops[index]/400);
    ScrollTrigger.update();
    if(focus) chapters[index].focus({preventScroll:true});
  }
  back.onclick=()=>go(current-1);
  next.onclick=()=>go(current+1);
  document.addEventListener("keydown",e=>{
    if(!tl || e.altKey || e.metaKey || e.ctrlKey) return;
    if(e.key==="ArrowRight") go(current+1);
    if(e.key==="ArrowLeft") go(current-1);
  });
  function followHash(){
    const i=chapters.findIndex(c=>"#"+c.id===location.hash);
    if (tl && i>=0) go(i,true);
  }
  document.querySelectorAll("nav a").forEach(link=>link.onclick=e=>{
    if (!tl || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    history.pushState(null,"",link.hash);
    followHash();
  });
  window.addEventListener("popstate",followHash);
  function buildTimeline() {
    const timeline=gsap.timeline({
      defaults:{ease:"none"},
      scrollTrigger:{trigger:track,start:"top top",end:"bottom bottom",scrub:true}
    });
    gsap.set(chapters.slice(1),{autoAlpha:0});
    chapters.forEach((scene,i)=>{
      const at=boundaries[i];
      const until=boundaries[i+1]||400;
      const photo=scene.querySelector("img");
      // Follow the paper, then settle into a full frame at the end.
      const origins=["80% 76%","50% 36%","50% 76%","68% 72%","70% 48%","60% 38%","63% 62%","84% 52%"];
      gsap.set(photo,{transformOrigin:origins[i]});
      timeline.fromTo(photo,{scale:i===1?1.18:1},{scale:i===0?1.18:i===7||i===1?1:1.045,duration:until-at},at);
      if (!i) return;
      timeline.to(chapters[i-1].querySelector(".copy"),{opacity:0,duration:3},at-3);
      timeline.to(chapters[i],{autoAlpha:1,duration:6},at-3);
      timeline.fromTo(scene.querySelector(".copy"),{opacity:0},{opacity:1,duration:3},at);
      timeline.set(chapters[i-1],{autoAlpha:0},at+3);
    });
    timeline.eventCallback("onUpdate",()=>showChapter(timeline.time()));
    showChapter(timeline.time());
    return timeline;
  }
  // Fall back to document flow whenever zoom or a short viewport needs more room.
  function layout(){
    const previous=current;
    if(tl){
      tl.scrollTrigger.kill();
      tl.kill(); tl=null;
      gsap.set(track.querySelectorAll("section,.copy,img"),{clearProps:"all"});
    }
    current=-1;
    chapters.forEach(c=>c.inert=false);
    root.classList.toggle("is-scroll-enhanced",!motion.matches);
    reader.hidden=motion.matches;
    if(motion.matches) return;
    const h=Math.max(...chapters.map(c=>c.querySelector(".copy").offsetHeight));
    track.style.setProperty("--copy-height",h+"px");
    const space=track.querySelector(".text-column").clientHeight;
    const art=track.querySelector("figure").offsetHeight;
    const needed=stacked.matches?h+art+34:Math.max(art,h);
    if(needed>space-12 || document.querySelector(".site-header").scrollWidth>innerWidth){
      root.classList.remove("is-scroll-enhanced");
      reader.hidden=true;
      return;
    }
    tl=buildTimeline();
    ScrollTrigger.refresh();
    if(previous>=0) go(previous);
  }
  layout();
  document.fonts.ready.then(()=>{layout();followHash()});
  window.addEventListener("load",followHash);
  let timer;
  let width=innerWidth;
  window.addEventListener("resize",()=>{
    if(width===innerWidth && matchMedia("(pointer:coarse)").matches)return;
    width=innerWidth;
    clearTimeout(timer);
    timer=setTimeout(layout,150);
  });
  motion.addEventListener("change",layout);
})();
