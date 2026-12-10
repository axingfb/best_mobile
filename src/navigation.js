// Only native scrolling of the main pane drives the dock. Restoration and other panes reset the reference.
export const scrollRules = Object.freeze({collapse:32, expand:20, top:2, horizontalSlop:6});
export function floatingNav(main, dock, isBlocked) {
  let compact=false, reference=0, suppress=false, horizontal=false, finger;
  const position=()=>Math.max(0,Math.min(main.scrollTop,main.scrollHeight-main.clientHeight));
  function set(next) {
    compact=next;
    dock.dataset.compact=String(compact);
    reference=position();
  }
  function reset(next=false) {
    suppress=true;
    set(next);
    requestAnimationFrame(()=>{reference=position(); suppress=false;});
  }
  function scroll() {
    const y=position();
    if(suppress || horizontal || isBlocked()) {reference=y; return;}
    if(y<=scrollRules.top) {set(false);return;}
    if(compact) {
      reference=Math.max(reference,y);
      if(reference-y>=scrollRules.expand) set(false);
    } else {
      reference=Math.min(reference,y);
      if(y-reference>=scrollRules.collapse) set(true);
    }
  }
  main.addEventListener('scroll',scroll,{passive:true});
  main.addEventListener('touchstart',e=>{const t=e.touches[0];finger={x:t.clientX,y:t.clientY};horizontal=false;},{passive:true});
  main.addEventListener('touchmove',e=>{
    if(!finger)return;
    const t=e.touches[0], x=Math.abs(t.clientX-finger.x), y=Math.abs(t.clientY-finger.y);
    if(Math.max(x,y)>scrollRules.horizontalSlop){horizontal=x>y;finger=null;}
  },{passive:true});
  for(const event of ['touchend','touchcancel']) main.addEventListener(event,()=>{horizontal=false;finger=null;},{passive:true});
  return {reset, get compact(){return compact;}};
}
