const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const script = fs.readFileSync(path.join(__dirname,'../assets/storefront-snow-20261220.js'),'utf8');

function environment(width=390,height=215) {
  let layer=null,rafId=0,intersection,resize,mutation,mediaChange;
  let drawn=[],lastFrame=[],drawCount=0;
  const frames=new Map(),docEvents={},winEvents={};
  const canvasContext={
    setTransform(...args){canvasContext.transform=args;},
    clearRect(){drawn=[];},
    beginPath(){},
    arc(x,y,r){drawn.push([x,y,r]);},
    fill(){lastFrame=drawn.slice();drawCount++;}
  };
  const hero={clientWidth:width,clientHeight:height,prepend(el){assert.equal(layer,null);layer=el;}};
  const document={
    documentElement:{dataset:{}},visibilityState:'visible',
    getElementById:id=>id==='hp-home-hero'?hero:null,
    addEventListener:(name,fn)=>docEvents[name]=fn,
    createElement(tag){
      assert.equal(tag,'canvas');
      return {style:{},attrs:{},getContext:()=>canvasContext,
        setAttribute(k,v){this.attrs[k]=v;},remove(){layer=null;}};
    }
  };
  const mq={matches:false,addEventListener:(_,fn)=>mediaChange=fn};
  const window={devicePixelRatio:3,
    matchMedia:()=>mq,IntersectionObserver:function(){},ResizeObserver:function(){},
    addEventListener:(name,fn)=>winEvents[name]=fn
  };
  const globals={
    window,document,Math,
    MutationObserver:class{constructor(fn){mutation=fn;}observe(target,opts){assert.equal(target,document.documentElement);assert.deepEqual([...opts.attributeFilter],['data-hp-storefront-theme']);}},
    IntersectionObserver:class{constructor(fn){intersection=fn;}observe(target){assert.equal(target,hero);}},
    ResizeObserver:class{constructor(fn){resize=fn;}observe(target){assert.equal(target,hero);}},
    requestAnimationFrame:fn=>{frames.set(++rafId,fn);return rafId;},
    cancelAnimationFrame:id=>frames.delete(id),
    fetch:()=>{throw Error('Decorative animation must not fetch');}
  };
  vm.runInNewContext(script,globals);
  return {
    get layer(){return layer;},get pending(){return frames.size;},
    get pixels(){return JSON.stringify(lastFrame);},get drawCount(){return drawCount;},
    theme(v){document.documentElement.dataset.hpStorefrontTheme=v;mutation();},
    view(v){intersection([{isIntersecting:v}]);},
    reduce(v){mq.matches=v;mediaChange();},
    visibility(v){document.visibilityState=v;docEvents.visibilitychange();},
    pagehide(){winEvents.pagehide();},pageshow(){winEvents.pageshow();},
    resize(w,h){hero.clientWidth=w;hero.clientHeight=h;resize();},
    tick(now){assert.equal(frames.size,1);const [id,fn]=frames.entries().next().value;frames.delete(id);fn(now);},
  };
}

test('snow is Christmas-only, behind text and non-interactive, with bounded backing resolution',()=>{
  for(const [w,h] of [[390,215],[1280,240]]){
    const e=environment(w,h);
    e.view(true);assert.equal(e.layer,null);assert.equal(e.pending,0);
    e.theme('christmas');
    assert.equal(e.layer.id,'hp-hero-snow');assert.equal(e.layer.attrs['aria-hidden'],'true');
    assert.match(e.layer.style.cssText,/pointer-events:none/);assert.match(e.layer.style.cssText,/z-index:-1/);
    assert.equal(e.layer.width,Math.round(w*1.75));assert.equal(e.layer.height,Math.round(h*1.75));
    assert.equal(e.pending,1);
    const initial=e.pixels;e.tick(100);e.tick(140);assert.notEqual(e.pixels,initial);
    const prev=e.drawCount;e.tick(150);assert.equal(e.drawCount,prev);
    e.theme('standard');assert.equal(e.layer,null);assert.equal(e.pending,0);
    e.theme('christmas');assert.equal(e.pending,1);e.theme('christmas');assert.equal(e.pending,1);
  }
});

test('scrolling away, hidden tabs and pagehide pause all animation frames; visible resumes',()=>{
  const e=environment();e.theme('christmas');assert.equal(e.layer,null);e.view(true);
  e.view(false);assert.equal(e.pending,0);e.view(true);assert.equal(e.pending,1);
  e.visibility('hidden');assert.equal(e.pending,0);e.visibility('visible');assert.equal(e.pending,1);
  e.pagehide();assert.equal(e.pending,0);e.pageshow();assert.equal(e.pending,1);
  e.resize(440,190);assert.equal(e.layer.width,770);assert.equal(e.pending,1);
});

test('reduced-motion preferences remove particles and disable frames; can be changed while viewing',()=>{
  const e=environment();e.reduce(true);e.theme('christmas');e.view(true);
  assert.equal(e.layer,null);assert.equal(e.pending,0);
  e.reduce(false);assert.equal(e.pending,1);e.reduce(true);assert.equal(e.layer,null);assert.equal(e.pending,0);
});

test('a page without the homepage hero exits without installing decoration',()=>{
  assert.doesNotThrow(()=>vm.runInNewContext(script,{document:{getElementById:()=>null}}));
});
