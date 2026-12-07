import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import home from '../styles/Home.module.css';
import styles from '../styles/ProjectOrbit.module.css';

const wrap = (n, length) => ((n % length) + length) % length;
const distance = (n, length) => wrap(n + length / 2, length) - length / 2;

function PreviewImage({ project, sizes, className }) {
  return <Image src={project.image} alt={project.alt || project.title} fill sizes={sizes}
    unoptimized={project.unoptimized} className={className} draggable={false} />;
}

export default function ProjectOrbit({ projects }) {
  const count = projects.length;
  const [mode, setMode] = useState('grid');
  const [reduced, setReduced] = useState(false);
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [position, setPosition] = useState(0);
  const [detail, setDetail] = useState(null);
  const gesture = useRef(null);
  const ignoreClick = useRef(false);
  const dialog = useRef(null);
  const opener = useRef(null);
  const stage = useRef(null);
  const initialized = useRef(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setReduced(media.matches);
      if (media.matches) setMode('grid');
      else if (!initialized.current && window.CSS?.supports('perspective', '800px')) setMode('orbit');
      initialized.current = true;
    };
    sync();
    media.addEventListener?.('change', sync);
    if (!media.addEventListener) media.addListener(sync);
    return () => { if (media.removeEventListener) media.removeEventListener('change', sync); else media.removeListener(sync); };
  }, []);

  useEffect(() => {
    if (!detail) return;
    const node = dialog.current;
    if (!node) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    node.querySelector('button')?.focus();
    return () => {
      if (node.open) node.close();
      document.body.style.overflow = old;
      opener.current?.focus();
    };
  }, [detail]);

  function select(next) {
    setIndex(wrap(next, count));
    setPosition(next);
  }
  function step(delta) { select(position + delta); }
  function activate(project, event) {
    if (ignoreClick.current) return;
    if (project.href) {
      // Preserve current destinations; the existing internal WLW case study remains available separately.
      if (project.href.startsWith('http')) window.open(project.href, '_blank', 'noopener,noreferrer');
      else window.location.assign(project.href);
    } else {
      opener.current = event.currentTarget;
      setDetail(project);
    }
  }
  function onDown(event) {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    ignoreClick.current = false;
    gesture.current = { id:event.pointerId, x:event.clientX, y:event.clientY, base:position, horizontal:false, time:event.timeStamp };
  }
  function onMove(event) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.x, dy = event.clientY - g.y;
    if (!g.horizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { gesture.current = null; return; }
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy)) return;
      g.horizontal = true;
      ignoreClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    const width = stage.current?.clientWidth || 600;
    setPosition(g.base - dx / Math.max(100, Math.min(220, width * .27)));
  }
  function onUp(event, cancelled = false) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    gesture.current = null;
    if (g.horizontal) {
      const dx = event.clientX - g.x;
      const duration = Math.max(80, event.timeStamp - g.time);
      const width = stage.current?.clientWidth || 600;
      const raw = g.base - dx / Math.max(100, Math.min(220, width * .27));
      const extra = cancelled ? 0 : Math.max(-1.1, Math.min(1.1, -dx / duration * .17));
      select(cancelled ? Math.round(position) : Math.round(raw + extra));
      setDragging(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      // A release following a drag must never activate a card.
      setTimeout(() => { ignoreClick.current = false; }, 0);
    }
  }
  function onKey(event) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      select(event.key === 'Home' ? 0 : count - 1);
    }
  }
  const current = projects[index];
  return <div className={styles.root}>
    <div className={styles.toolbar}>
      <div className={styles.edition}><span className={styles.dot} /> ODI ORBIT / SELECTED WORK</div>
      <div className={styles.switcher} role="group" aria-label="Project display">
        <button type="button" aria-pressed={mode === 'orbit'} disabled={reduced} onClick={() => setMode('orbit')}>Orbit</button>
        <button type="button" aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}>Grid</button>
      </div>
    </div>
    {mode === 'orbit' && !reduced ? <>
      <div ref={stage} className={styles.stage} data-dragging={dragging}
        role="region" aria-label="Interactive project orbit" tabIndex={0} onKeyDown={onKey}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={event => onUp(event)}
        onPointerCancel={event => onUp(event,true)} onLostPointerCapture={event => onUp(event,true)}>
        <div className={styles.guide} aria-hidden="true" />
        <div className={styles.crosshair} aria-hidden="true">+</div>
        {projects.map((p,i) => {
          const offset = distance(i - position, count);
          const angle = offset * Math.PI * 2 / count;
          const depth = Math.cos(angle);
          const visible = Math.abs(offset) < 3.65;
          const active = i === index;
          return <button key={p.title} type="button" className={styles.card} tabIndex={active ? 0 : -1}
            aria-label={active ? (p.href ? 'Open ' : 'Enlarge ') + p.title : 'Select ' + p.title}
            aria-hidden={!visible || undefined} data-active={active}
            style={{'--x': Math.sin(angle).toFixed(4), '--z': (depth-1).toFixed(4),
              '--y': (Math.abs(Math.sin(angle)) * .34 + (1-depth)*.12).toFixed(4),
              '--turn': (-Math.sin(angle)*27).toFixed(1)+'deg', '--scale': (.59+.41*Math.max(0,depth)).toFixed(3),
              opacity:visible ? Math.max(.22,.4+.6*Math.max(0,depth)) : 0,
              zIndex:Math.round((depth+1)*100), pointerEvents:visible?'auto':'none'}}
            onClick={event => { if (ignoreClick.current) return; if (active) activate(p,event); else select(Math.round(position + distance(i-position,count))); }}>
            <div className={styles.art}><PreviewImage project={p} sizes="(max-width: 760px) 72vw, 460px" />
              {p.inProgress && <span className={styles.ribbon}>IN PROGRESS</span>}
            </div>
            <div className={styles.cardMeta}><span>{p.title}</span><span>{String(i+1).padStart(2,'0')}</span></div>
          </button>;
        })}
      </div>
      <div className={styles.deck}>
        <div className={styles.now} aria-live="polite">
          <span className={styles.count}>{String(index+1).padStart(2,'0')} / {String(count).padStart(2,'0')}</span>
          <h3>{current.title}</h3><p>{current.category}</p>
          <div className={styles.links}>
            <button type="button" className={styles.open} onClick={event=>activate(current,event)}>{current.href?'Open project':'Enlarge project'} <span aria-hidden="true">↗</span></button>
            {current.title === 'WLW' && <a className={styles.caseLink} href="/projects/wlw">Case study ↗</a>}
          </div>
        </div>
        <div className={styles.controls}>
          <div className={styles.arrows}>
            <button type="button" aria-label="Previous project" onClick={()=>step(-1)}>←</button>
            <button type="button" aria-label="Next project" onClick={()=>step(1)}>→</button>
          </div>
          <span className={styles.hint}>DRAG / SWIPE TO EXPLORE</span>
        </div>
      </div>
      <div className={styles.ticks} role="group" aria-label="Choose a project">
        {projects.map((p,i)=><button type="button" key={p.title} aria-label={'Select '+p.title} aria-current={index===i?'true':undefined}
          onClick={()=>select(Math.round(position + distance(i-position,count)))}><span /></button>)}
      </div>
    </> : <div className={home.projectGrid}>
      {projects.map((p,i)=> {
        const Tag = p.href ? 'a' : 'button';
        return <Tag key={p.title} className={home.projectCard+' '+styles.gridCard} href={p.href}
          type={p.href?undefined:'button'} target={p.href?.startsWith('http')?'_blank':undefined}
          rel={p.href?.startsWith('http')?'noopener noreferrer':undefined}
          aria-label={(p.href?'Open ':'Enlarge ')+p.title}
          onClick={p.href?undefined:event=>activate(p,event)}>
          <div className={home.projectImage}><PreviewImage project={p} sizes="(max-width: 760px) 100vw, 50vw"/>
            {p.inProgress && <span className={home.progressRibbon}>IN PROGRESS</span>}
            <div className={home.projectOverlay}><span>{p.href?'↗':'+'}</span></div>
          </div>
          <div className={home.projectMeta}><h3>{p.title}</h3><p>{p.category}</p></div>
        </Tag>;
      })}
    </div>}
    {detail && <dialog ref={dialog} className={styles.dialog} aria-labelledby="orbit-detail-title"
      onCancel={event=>{event.preventDefault();setDetail(null);}}
      onClick={event=>{if(event.target===event.currentTarget)setDetail(null);}}>
      <div className={styles.modalInner}>
        <div className={styles.modalTop}><span>ODI / PROJECT ARCHIVE</span><button type="button" aria-label="Close project preview" onClick={()=>setDetail(null)}>✕</button></div>
        <div className={styles.modalArt}><PreviewImage project={detail} sizes="(max-width: 760px) 92vw, 1000px"/></div>
        <div className={styles.modalMeta}><h3 id="orbit-detail-title">{detail.title}</h3><p>{detail.category}</p></div>
      </div>
    </dialog>}
  </div>;
}
