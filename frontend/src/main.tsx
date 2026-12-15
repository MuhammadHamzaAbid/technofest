import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './landing.css';

type Skill = { id: number; name: string; category: string };
type Person = { id: number; name: string; username: string; email: string; university: string; bio: string; offers: Skill[]; wants: Skill[]; score?: number; mutual?: boolean; matchReason?: string };
type Exchange = { id: number; other: string; otherId: number; otherInitial: string; iTeach: string; iLearn: string; status: string; incoming: boolean; date: string; message?: string };
type Session = { authenticated: boolean; profile?: Person };
type Page = 'overview' | 'discover' | 'matches' | 'exchanges' | 'profile' | 'swap';

async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  const csrf = document.cookie.split('; ').find(x => x.startsWith('csrftoken='))?.split('=')[1];
  if (csrf && options.method && options.method !== 'GET') headers.set('X-CSRFToken', decodeURIComponent(csrf));
  const response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data as T;
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [pathname, setPathname] = useState(window.location.pathname);
  const [page, setPage] = useState<Page>('overview');
  const [selectedPerson, setSelectedPerson] = useState<number | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [counts, setCounts] = useState({ pending: 0, accepted: 0, completed: 0 });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
    setPathname(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => {
    document.title = session?.authenticated ? 'Your learning circle · SkillSwap' : pathname.startsWith('/signup') ? 'Join SkillSwap · Learn in both directions' : 'SkillSwap · Trade skills, learn together';
  }, [pathname, session?.authenticated]);

  const refreshPeople = async (q = '', category = '') => {
    try { const d = await api<{ people: Person[] }>(`/api/people/?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`); setPeople(d.people); } catch (e) { setNotice((e as Error).message); }
  };
  const refreshExchanges = async () => {
    try { const d = await api<{ exchanges: Exchange[]; counts: typeof counts }>('/api/exchanges/'); setExchanges(d.exchanges); setCounts(d.counts); } catch (e) { setNotice((e as Error).message); }
  };
  useEffect(() => { api('/api/csrf/').then(() => api<Session>('/api/session/')).then(s => { setSession(s); if (s.authenticated) { void refreshPeople(); void refreshExchanges(); void api<{ skills: Skill[] }>('/api/skills/').then(d => setSkills(d.skills)); } }).catch(() => setSession({ authenticated: false })); }, []);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 4200); return () => window.clearTimeout(timer); }, [notice]);

  const enter = async (username: string, password: string, signup?: { name: string; email: string }) => {
    setBusy(true);
    try {
      await api('/api/csrf/');
      const s = signup
        ? await api<Session>('/api/signup/', { method: 'POST', body: JSON.stringify({ username, password, ...signup }) })
        : await api<Session>('/api/login/', { method: 'POST', body: JSON.stringify({ username, password }) });
      setSession(s); setPage(signup ? 'profile' : 'overview'); navigate('/app/');
      await Promise.all([refreshPeople(), refreshExchanges(), api<{ skills: Skill[] }>('/api/skills/').then(d => setSkills(d.skills))]);
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  };
  const logout = async () => { await api('/api/logout/', { method: 'POST' }); setSession({ authenticated: false }); setPage('overview'); navigate('/'); };
  const openSwap = (id: number) => { setSelectedPerson(id); setPage('swap'); };
  const requestSwap = async (message = '') => {
    if (!selectedPerson) return;
    setBusy(true);
    try { await api('/api/exchanges/', { method: 'POST', body: JSON.stringify({ personId: selectedPerson, message }) }); setNotice('Your exchange invitation is on its way.'); setPage('exchanges'); await refreshExchanges(); }
    catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  };
  const exchangeAction = async (id: number, action: string) => {
    try { await api(`/api/exchanges/${id}/${action}/`, { method: 'POST', body: '{}' }); setNotice(action === 'complete' ? 'A little learning, completed.' : `Request ${action}ed.`); await refreshExchanges(); }
    catch (e) { setNotice((e as Error).message); }
  };
  const saveProfile = async (data: { name: string; university: string; bio: string; offered: number[]; wanted: number[] }) => {
    try { const d = await api<{ profile: Person }>('/api/profile/', { method: 'PUT', body: JSON.stringify(data) }); setSession({ authenticated: true, profile: d.profile }); setNotice('Your profile is up to date.'); await refreshPeople(); setPage('overview'); }
    catch (e) { setNotice((e as Error).message); }
  };

  if (session === null) return <div className="loading"><div className="brand-mark">s<span>↗</span></div><p>Finding your circle…</p></div>;
  if (!session.authenticated || !session.profile) {
    const signup = pathname.startsWith('/signup');
    const login = pathname.startsWith('/login');
    if (!signup && !login) return <Landing onJoin={() => navigate('/signup/')} onLogin={() => navigate('/login/')} />;
    return <Auth initialSignup={signup} onNavigate={mode => navigate(mode === 'signup' ? '/signup/' : '/login/')} onEnter={enter} busy={busy} notice={notice} />;
  }
  const me = session.profile;
  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" onClick={() => setPage('overview')}><span className="brand-mark">s<span>↗</span></span><span>skill<span className="brand-soft">swap</span><small>LEARN IN BOTH DIRECTIONS</small></span></a><div className="side-label">YOUR SPACE</div><nav className="nav">
      <NavItem icon="⌂" label="Overview" active={page === 'overview'} onClick={() => setPage('overview')} />
      <NavItem icon="⌕" label="Discover skills" active={page === 'discover'} onClick={() => { setPage('discover'); void refreshPeople(); }} />
      <NavItem icon="⟷" label="Your matches" active={page === 'matches' || page === 'swap'} onClick={() => { setPage('matches'); void refreshPeople(); }} />
      <NavItem icon="◷" label="Exchanges" active={page === 'exchanges'} onClick={() => { setPage('exchanges'); void refreshExchanges(); }} />
    </nav><div className="sidebar-bottom"><div className="campus-note"><div className="campus-icon">✳</div><strong>Good things grow<br/>when shared.</strong><span>One skill at a time.</span></div><button className="user-mini" onClick={() => { setPage('profile'); void api<{ skills: Skill[] }>('/api/skills/').then(d => setSkills(d.skills)); }}><span className="avatar">{me.name.slice(0, 1)}</span><span><b>{me.name}</b><small>{me.university}</small></span><span className="more">···</span></button><button className="logout" onClick={() => void logout()}>Log out ↗</button></div></aside>
    <main className="main"><header className="topbar"><div className="crumb">AIR UNIVERSITY <span>/</span> STUDENT COMMUNITY</div><div className="top-actions"><span className="live"><i/> Community is growing</span><button className="top-avatar" onClick={() => setPage('profile')}>{me.name.slice(0, 1)}</button></div></header>
      {notice && <div className="toast">{notice}<button onClick={() => setNotice('')}>×</button></div>}
      {page === 'overview' && <Overview me={me} people={people} counts={counts} onExplore={() => { setPage('matches'); void refreshPeople(); }} onProfile={() => setPage('profile')} onSwap={openSwap} />}
      {page === 'discover' && <PeoplePage title="Find your next teacher." subtitle="Look for the skill, then meet the person behind it." people={people} onSwap={openSwap} onFilter={refreshPeople} />}
      {page === 'matches' && <PeoplePage title="Where paths cross." subtitle="Your best exchange starts with something you both want to share." people={people} onSwap={openSwap} onFilter={refreshPeople} explain />}
      {page === 'swap' && selectedPerson && <SwapPage personId={selectedPerson} me={me} onBack={() => setPage('matches')} onRequest={requestSwap} busy={busy} />}
      {page === 'exchanges' && <ExchangesPage items={exchanges} counts={counts} onAction={exchangeAction} />}
      {page === 'profile' && <ProfilePage me={me} skills={skills} onSave={saveProfile} />}
    </main>
  </div>;
}

function NavItem({ icon, label, active, onClick }: { icon: string; label: string; active: boolean; onClick: () => void }) { return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}><i>{icon}</i>{label}{label === 'Your matches' && <span className="nav-dot">NEW</span>}</button>; }
function Brand({ onClick }: { onClick?: () => void } = {}) { return <a href="/" className="brand" onClick={event => { if (onClick) { event.preventDefault(); onClick(); } }}><span className="brand-mark">s<span>↗</span></span><span>skill<span className="brand-soft">swap</span><small>LEARN IN BOTH DIRECTIONS</small></span></a>; }

function Landing({ onJoin, onLogin }: { onJoin: () => void; onLogin: () => void }) {
  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>('[data-reveal]');
    if (typeof IntersectionObserver === 'undefined') {
      elements.forEach(element => element.classList.add('revealed'));
      return;
    }
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('revealed'); observer.unobserve(entry.target); }
    }), { threshold: 0.12 });
    elements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return <div className="landing-shell">
    <header className="landing-nav"><Brand onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}/><nav aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#explore-skills">Explore skills</a><a href="#why-skillswap">Why SkillSwap</a></nav><div className="landing-actions"><button className="landing-login" onClick={onLogin}>Log in</button><button className="btn landing-cta" onClick={onJoin}>Join SkillSwap <span>↗</span></button></div></header>
    <main>
      <section className="landing-hero"><div className="landing-hero-copy"><div className="landing-kicker"><span>✳</span> A CAMPUS FULL OF THINGS TO TEACH</div><h1>What you know<br/><em>can take someone</em><br/>somewhere new.</h1><p>SkillSwap brings students together to trade skills, share what they know, and learn what comes next. No money changes hands. Just curiosity.</p><div className="landing-hero-actions"><button className="btn landing-cta landing-cta-large" onClick={onJoin}>Find your skill swap <span>→</span></button><a className="landing-text-link" href="#how-it-works"><span className="play-icon">▶</span> See how it works</a></div><div className="landing-proof"><div className="proof-avatars"><span>A</span><span>H</span><span>S</span><i>+</i></div><span><b>One campus. A hundred ways to grow.</b><small>Peer learning, made personal.</small></span></div></div><HeroSwap onJoin={onJoin}/><div className="hero-side-note">A SKILL EXCHANGE IN MOTION <span>01 — 02</span></div></section>
      <div className="skill-marquee"><span>GOOD THINGS TO LEARN</span><div><b>Graphic design</b><i>✳</i><b>Python</b><i>✳</i><b>Video editing</b><i>✳</i><b>Digital marketing</b><i>✳</i><b>Public speaking</b><i>✳</i><b>And whatever you know</b></div></div>
      <section id="how-it-works" className="landing-section how-section"><div className="section-heading" data-reveal><div className="eyebrow">THREE STEPS. TWO NEW SKILLS.</div><h2>Learning works<br/><em>better together.</em></h2><p>Turn a skill you already have into a door to something new.</p></div><div className="step-grid"><Step number="01" icon="✳" title="Bring what you know" text="Build a profile with skills you’re happy to teach and the ones you’re curious about."/><Step number="02" icon="⌕" title="Find your kind of match" text="Explore people with complementary skills. See the fit before you reach out."/><Step number="03" icon="↗" title="Trade, practice, grow" text="Send an exchange request, meet up, and learn by making something together."/></div></section>
      <section id="explore-skills" className="landing-explore"><div className="explore-copy" data-reveal><div className="eyebrow">NOT A COURSE CATALOG. A PEOPLE CATALOG.</div><h2>Find the person<br/>behind the <em>skill.</em></h2><p>Search by skill or field. Browse real student profiles. Discover the experience, style, and perspective that make every exchange different.</p><button className="btn explore-button" onClick={onJoin}>Explore the community <span>→</span></button><div className="explore-categories"><span>DESIGN</span><span>TECH</span><span>MEDIA</span><span>BUSINESS</span><span>COMMUNICATION</span></div></div><div className="explore-preview" data-reveal><div className="preview-topline"><span><i/> COMMUNITY MATCH</span><span>BUILT ON MUTUAL SKILLS</span></div><div className="preview-match"><div className="preview-person"><div className="preview-avatar ayesha">A</div><small>CAN TEACH</small><b>Graphic design</b><span>WANTS TO LEARN · Python</span></div><div className="preview-score"><div className="preview-arrows">↗<i/>↙</div><b>100</b><small>PERFECT<br/>SWAP FIT</small></div><div className="preview-person right"><div className="preview-avatar hamza">H</div><small>CAN TEACH</small><b>Python</b><span>WANTS TO LEARN · Design</span></div></div><div className="preview-note"><span>✳</span><p><b>Good fit, Ayesha & Hamza.</b><br/>You both have exactly what the other wants to learn.</p><i>↗</i></div><div className="preview-bottom"><span>01 / 03 MATCHES FOUND</span><button onClick={onJoin}>See who you could learn with ↗</button></div></div></section>
      <section id="why-skillswap" className="landing-section why-section"><div className="section-heading centered" data-reveal><div className="eyebrow">A DIFFERENT KIND OF LEARNING</div><h2>More than a skill.<br/><em>A two-way street.</em></h2><p>When students learn from students, everybody brings something to the table.</p></div><div className="benefit-grid"><Benefit icon="↔" title="No price of admission" text="Your time and know-how are the exchange. No fees, credits, or awkward tabs."/><Benefit icon="✳" title="Learn by doing" text="Trade tutorials for real practice, useful feedback, and small projects you can finish."/><Benefit icon="⌕" title="Find your people" text="Meet curious students beyond your usual classes and circles."/><Benefit icon="↗" title="Everybody teaches" text="You don’t need to know everything. You just need one thing to share."/></div></section>
      <section className="landing-final"><div className="final-spark">✳</div><div className="eyebrow">YOUR NEXT SKILL IS CLOSER THAN YOU THINK</div><h2>Come curious.<br/><em>Leave with more.</em></h2><p>Start with one skill you know. See where the exchange takes you.</p><button className="btn final-cta" onClick={onJoin}>Get started — it’s free <span>→</span></button><small>Free to join · Skills for skills · Made for students</small></section>
    </main><footer className="landing-footer"><Brand onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}/><span>LEARN IN BOTH DIRECTIONS</span><span>AIRICE ’26 · KARACHI CAMPUS</span><button onClick={onLogin}>Already a member? Log in ↗</button></footer>
  </div>;
}

function HeroSwap({ onJoin }: { onJoin: () => void }) {
  return <div className="hero-swap" aria-label="Ayesha and Hamza exchange graphic design and Python skills"><div className="hero-art-orbit orbit-a"/><div className="hero-art-orbit orbit-b"/><div className="floating-note note-top"><span>YOUR NEXT SKILL</span><b>is already<br/>on campus.</b></div><div className="match-window"><div className="match-window-top"><span><i/> A GREAT MATCH</span><span>↗</span></div><div className="match-window-body"><div className="match-profile"><div className="hero-avatar avatar-aya">A</div><b>Ayesha</b><small>DESIGNER · TEACHER</small><span>Graphic design</span></div><div className="hero-link"><div className="hero-score"><b>100</b><small>MATCH</small></div><div className="arrow-line"><i>↗</i><span/><i>↙</i></div><small>SKILLS CROSS HERE</small></div><div className="match-profile"><div className="hero-avatar avatar-ham">H</div><b>Hamza</b><small>CODER · LEARNER</small><span>Python</span></div></div><div className="match-window-bottom"><span>YOU TEACH</span><b>Graphic design</b><i>↔</i><span>YOU LEARN</span><b>Python</b></div></div><button className="floating-note note-bottom" onClick={onJoin}><span>NO MONEY. ALL MOMENTUM.</span><b>Make your first match <i>→</i></b></button><div className="hero-spark spark-one">✳</div><div className="hero-spark spark-two">✳</div></div>;
}

function Step({number,icon,title,text}:{number:string;icon:string;title:string;text:string}) { return <article className="step-card" data-reveal><div className="step-card-top"><span>{number} / 03</span><i>{icon}</i></div><h3>{title}</h3><p>{text}</p><div className="step-line"><span/></div></article>; }
function Benefit({icon,title,text}:{icon:string;title:string;text:string}) { return <article className="benefit" data-reveal><div className="benefit-icon">{icon}</div><h3>{title}</h3><p>{text}</p></article>; }

function Auth({ initialSignup, onNavigate, onEnter, busy, notice }: { initialSignup: boolean; onNavigate: (mode: 'signup' | 'login') => void; onEnter: (u: string, p: string, s?: {name:string;email:string}) => Promise<void>; busy: boolean; notice: string }) {
  const [signup, setSignup] = useState(initialSignup);
  useEffect(() => setSignup(initialSignup), [initialSignup]);
  const changeMode = (next: boolean) => { setSignup(next); onNavigate(next ? 'signup' : 'login'); };
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [name, setName] = useState(''); const [email, setEmail] = useState('');
  const submit = (e: FormEvent) => { e.preventDefault(); void onEnter(username, password, signup ? { name, email } : undefined); };
  return <div className="auth-page"><div className="auth-topline"><Brand/><span className="campus-chip"><i/> AIR UNIVERSITY · KARACHI CAMPUS</span></div><div className="auth-wrap"><section className="auth-side"><div className="eyebrow">STUDENT-TO-STUDENT LEARNING</div><h1>Trade what you know<br/>for what you’re <em>curious about.</em></h1><p>Learn graphic design from a peer. Teach Python in return. No fees, just an honest exchange.</p><ExchangeIllustration/><div className="auth-side-foot"><span>✳</span> Every student has something worth sharing.</div></section><section className="auth-form"><div className="auth-form-mark">↗</div><div className="eyebrow">{signup ? 'MAKE YOURSELF AT HOME' : 'YOUR CAMPUS LEARNING CIRCLE'}</div><h2>{signup ? 'Join the circle.' : 'Welcome back.'}</h2><p className="muted">{signup ? 'Create your account and share what you know.' : 'Your next skill could be one conversation away.'}</p>{notice && <div className="inline-error">{notice}</div>}<form onSubmit={submit}>{signup && <><label>Your name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Ayesha Khan" autoComplete="name" required/><label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@university.edu" autoComplete="email" required/></>}<label>Username</label><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Your campus username" autoComplete="username" required/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder={signup?'At least 8 characters':'Your password'} autoComplete={signup?'new-password':'current-password'} required/><button className="btn btn-primary full" disabled={busy}>{busy ? 'One moment…' : signup ? 'Create your profile' : 'Log in'} <span>→</span></button></form><div className="form-foot">{signup ? 'Already a member?' : 'New to the exchange?'} <button onClick={()=>changeMode(!signup)}>{signup?'Log in':'Create an account'}</button></div>{!signup && <div className="demo-hint"><span>TRY THE DEMO</span><b>student_a</b><i>/</i><b>skillswap123</b></div>}<div className="auth-promise"><span>◈</span> No payments. No credits. Just skill for skill.</div></section></div><footer className="auth-footer"><span>SKILLSWAP</span><span>AIRICE ’26 · VIBE CODING CHALLENGE</span><span>LEARN IN BOTH DIRECTIONS ↗</span></footer></div>;
}

function ExchangeIllustration() {
  return <div className="exchange-illustration"><div className="exchange-glow"/><div className="exchange-orbit orbit-one"/><div className="exchange-orbit orbit-two"/><div className="exchange-card card-ayesha"><div className="exchange-card-head"><span className="mini-avatar warm">A</span><span><b>Ayesha</b><small>SHARES WHAT SHE KNOWS</small></span><i>01</i></div><div className="exchange-skill">Graphic<br/><em>design</em></div><div className="exchange-chip">✳ CAN TEACH</div></div><div className="exchange-card card-hamza"><div className="exchange-card-head"><span className="mini-avatar mint">H</span><span><b>Hamza</b><small>LEARNING BY MAKING</small></span><i>02</i></div><div className="exchange-skill">Python<br/><em>programming</em></div><div className="exchange-chip">✳ CAN TEACH</div></div><div className="exchange-cross"><span>↗</span><i/><span>↙</span></div><div className="exchange-caption"><span>ONE GOOD SWAP</span><b>Both leave with something new.</b></div><div className="exchange-sticker">NO<br/>MONEY<br/>NEEDED</div></div>;
}

function Overview({ me, people, counts, onExplore, onProfile, onSwap }: { me: Person; people: Person[]; counts: {pending:number;accepted:number;completed:number}; onExplore:()=>void; onProfile:()=>void; onSwap:(id:number)=>void }) {
  return <section className="page-wrap"><div className="welcome-row"><div><div className="eyebrow">MONDAY, YOUR CAMPUS COMMUNITY</div><h1>Make room for <em>something new.</em></h1><p className="muted">Your skills can take someone further. Theirs can do the same for you.</p></div><button onClick={onProfile} className="btn btn-outline">Tune your profile <span>↗</span></button></div><section className="hero-band"><div className="hero-copy"><div className="hero-tag"><span>✳</span> THE SKILL EXCHANGE</div><h2>Give a little.<br/>Grow a <em>lot.</em></h2><p>One conversation can unlock a whole new way of thinking. What are you ready to learn?</p><button onClick={onExplore} className="btn btn-cream">Find your person <span>→</span></button></div><div className="hero-visual"><div className="skill-note note-one"><span>YOU TEACH</span><b>{me.offers[0]?.name || 'Your skills'}</b><i>↗</i></div><div className="swap-symbol">⤴<span>⤵</span></div><div className="skill-note note-two"><span>YOU LEARN</span><b>{me.wants[0]?.name || 'Something new'}</b><i>↗</i></div><div className="hero-stamp">SKILLS<br/>GO BOTH<br/>WAYS</div><div className="hero-squiggle">↗</div></div><div className="hero-index">01 — 04</div></section><div className="section-head"><div><div className="eyebrow">A LITTLE MOMENTUM</div><h2>Your exchange rhythm</h2></div></div><div className="stat-strip"><Stat label="Waiting in the wings" count={counts.pending} state="pending"/><Stat label="Ready to begin" count={counts.accepted} state="accepted"/><Stat label="Little wins, collected" count={counts.completed} state="completed"/></div><div className="section-head match-head"><div><div className="eyebrow">GOOD THINGS START HERE</div><h2>People you might click with</h2></div><button className="text-link" onClick={onExplore}>All your matches ↗</button></div><div className="person-grid">{people.slice(0,3).map(p=><PersonCard key={p.id} person={p} onClick={()=>onSwap(p.id)}/>)}{people.length===0&&<Empty text="Add skills to your profile to find people to learn with."/>}</div><div className="closing-note"><span>✳</span><p>There’s no such thing as a one-way education.<br/><b>Everyone’s a teacher. Everyone’s a student.</b></p></div></section>;
}
function Stat({label,count,state}:{label:string;count:number;state:string}) { return <div className="stat"><span>{label}</span><b>{String(count).padStart(2,'0')}</b><small>{state}</small></div>; }
function PersonCard({person,onClick}:{person:Person;onClick:()=>void}) { return <article className="person-card"><div className="person-top"><div className="portrait">{person.name.slice(0,1)}</div><div className={`match-badge ${person.mutual?'perfect':''}`}><b>{person.score??0}%</b><small>{person.mutual?'PERFECT MATCH':person.score?'PARTIAL MATCH':'NEW'}</small></div></div><div className="person-info"><h3>{person.name}</h3><div className="person-school">{person.university}</div><p>{person.bio||'Curious, collaborative, and ready to share.'}</p>{person.score? <p className="match-reason">✳ {person.matchReason}</p>:null}<SkillLine label="CAN TEACH" skills={person.offers}/><SkillLine label="HOPES TO LEARN" skills={person.wants}/></div><button className="card-link" onClick={onClick}>See how you could swap <span>↗</span></button></article>; }
function SkillLine({label,skills}:{label:string;skills:Skill[]}) { return <div className={`person-skill ${label.startsWith('HOPES')?'wants':''}`}><span>{label}</span><b>{skills.slice(0,2).map(x=>x.name).join(', ')||'Still adding skills'}</b></div>; }
function PeoplePage({title,subtitle,people,onSwap,onFilter,explain=false}:{title:string;subtitle:string;people:Person[];onSwap:(id:number)=>void;onFilter:(q?:string,c?:string)=>Promise<void>;explain?:boolean}) {
  const [q,setQ]=useState(''); const [category,setCategory]=useState(''); const [categories,setCategories]=useState<string[]>([]);
  useEffect(()=>{api<{categories:string[]}>('/api/people/').then(d=>setCategories(d.categories)).catch(()=>{});},[]);
  const submit=(e:FormEvent)=>{e.preventDefault();void onFilter(q,category);};
  return <section className="page-wrap"><div className="eyebrow">{explain?'THE RIGHT SKILLS, IN THE RIGHT PEOPLE':'A CAMPUS FULL OF POSSIBILITY'}</div><h1>{title.includes('next teacher')?<>Find your <em>next teacher.</em></>:<>Where paths <em>cross.</em></>}</h1><p className="muted page-intro">{subtitle}</p>{explain&&<div className="match-explainer"><span>⟷</span><p><b>How the match score works</b><br/>A mutual exchange scores 100. A one-way match scores 50. Shared teaching categories add 10 points to a partial match.</p><div className="score-examples"><b>100<small>mutual</small></b><b>60<small>partial + field</small></b><b>50<small>one-way</small></b></div></div>}<form className="search-bar" onSubmit={submit}><span>⌕</span><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Try Python, design, or a name…"/><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Every kind of skill</option>{categories.map(c=><option key={c}>{c}</option>)}</select><button className="btn btn-primary">Find people →</button></form><div className="result-count">{people.length} PEOPLE IN YOUR CIRCLE <span>·</span> SKILLS SHARED FREELY</div><div className="person-grid">{people.map(p=><PersonCard key={p.id} person={p} onClick={()=>onSwap(p.id)}/>)}{people.length===0&&<Empty text="Try another skill or update your profile to see matches."/>}</div></section>;
}
function SwapPage({personId,me,onBack,onRequest,busy}:{personId:number;me:Person;onBack:()=>void;onRequest:(message:string)=>void;busy:boolean}) {
  const [match,setMatch]=useState<{person:Person;score:number;mutual:boolean;explanation:string;explanationLabel:string;requestDraft:string;learningPlan:string[]}|null>(null); const [error,setError]=useState(''); const [draft,setDraft]=useState('');
  useEffect(()=>{api<typeof match>(`/api/people/${personId}/`).then(x=>{setMatch(x);setDraft(x?.requestDraft||'');}).catch(e=>setError((e as Error).message));},[personId]);
  if(!match)return <section className="page-wrap swap-page"><button className="back-link" onClick={onBack}>← Back to your matches</button><p>{error||'Putting your skills side by side…'}</p></section>;
  const other=match.person; const mySkill=me.offers.find(s=>other.wants.some(w=>w.id===s.id))||me.offers[0]; const theirSkill=other.offers.find(s=>me.wants.some(w=>w.id===s.id))||other.offers[0];
  return <section className="page-wrap swap-page"><button onClick={onBack} className="back-link">← Back to your matches</button><div className="eyebrow center">THE GOOD PART IS, YOU BOTH GROW</div><h1 className="center">A lovely <em>trade of minds.</em></h1><div className="swap-board"><div className="swap-student"><div className="portrait big">{me.name.slice(0,1)}</div><h3>{me.name} <span>YOU</span></h3><small>YOU SHARE</small><b>{mySkill?.name||'Your experience'}</b></div><div className="swap-middle"><div className="score-ring" style={{'--score':`${match.score}%`} as React.CSSProperties}><div><b>{match.score}%</b><small>MATCH</small></div></div><div className="cross-arrows"><span>↗</span><i></i><span>↙</span></div><small>{match.mutual?'MUTUAL SKILL FIT':'PARTIAL SKILL FIT'}</small></div><div className="swap-student"><div className="portrait big alt">{other.name.slice(0,1)}</div><h3>{other.name}</h3><small>THEY SHARE</small><b>{theirSkill?.name||'Their experience'}</b></div><div className="swap-you-learn">↖ <span>YOU LEARN {theirSkill?.name||'something new'}</span></div><div className="swap-they-learn"><span>THEY LEARN {mySkill?.name||'something new'}</span> ↗</div></div><div className="match-story"><div className="story-icon">✳</div><div><div className="eyebrow">{match.explanationLabel}</div><p>{match.explanation}</p></div></div>{match.mutual&&<><div className="profile-section ai-plan"><div className="profile-heading"><span>✳</span><div><h2>Your first three sessions</h2><p>A practical first step, then space to practice and build together.</p></div></div><ol>{match.learningPlan.map((step,i)=><li key={i}>{step}</li>)}</ol></div><div className="profile-section request-draft"><div className="profile-heading"><span>↗</span><div><h2>Make the first hello</h2><p>Personalize this suggested invitation before you send it.</p></div></div><textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={3} maxLength={500}/><button onClick={()=>onRequest(draft)} disabled={busy} className="btn btn-primary">{busy?'Sending…':`Send invite to ${other.name.split(' ')[0]}`} <span>→</span></button><small>No money changes hands. Just time, curiosity, and a little generosity.</small></div></>}{!match.mutual&&<div className="partial-note">A partial match can be a starting point. Add complementary skills to your profile to unlock a direct swap.</div>}</section>;
}
function ExchangesPage({items,counts,onAction}:{items:Exchange[];counts:{pending:number;accepted:number;completed:number};onAction:(id:number,a:string)=>void}) {
  const [state,setState]=useState('all'); const shown=useMemo(()=>state==='all'?items:items.filter(x=>x.status===state),[items,state]);
  return <section className="page-wrap"><div className="eyebrow">A LITTLE LEARNING GOES A LONG WAY</div><h1>Your exchange <em>story.</em></h1><p className="muted page-intro">Every request is the start of something worth learning.</p><div className="tabs">{[['all','All exchanges'],['pending','Waiting'],['accepted','Ready'],['completed','Completed']].map(([k,v])=><button key={k} className={state===k?'selected':''} onClick={()=>setState(k)}>{v}</button>)}</div><div className="exchange-list">{shown.map(item=><article className="exchange-row" key={item.id}><div className="portrait">{item.otherInitial}</div><div className="exchange-main"><div className="exchange-title"><b>{item.other}</b><span className={`status status-${item.status}`}>{item.status}</span></div><p>You share <b>{item.iTeach}</b><span className="exchange-arrow">→</span> learn <b>{item.iLearn}</b></p>{item.message&&<blockquote className="exchange-message">“{item.message}”</blockquote>}<small>Started {new Date(item.date).toLocaleDateString()}</small></div><div className="exchange-actions">{item.status==='pending'&&item.incoming&&<><button className="btn btn-primary small-btn" onClick={()=>onAction(item.id,'accept')}>Accept</button><button className="quiet-btn" onClick={()=>onAction(item.id,'reject')}>Decline</button></>}{item.status==='accepted'&&<button className="btn btn-outline small-btn" onClick={()=>onAction(item.id,'complete')}>Mark complete ✓</button>}</div></article>)}{shown.length===0&&<Empty text="No exchanges in this chapter yet. Meet someone in Discover and suggest a skill swap."/>}</div><div className="exchange-summary"><b>{counts.pending}</b> waiting <b>{counts.accepted}</b> ready <b>{counts.completed}</b> completed</div></section>;
}
function ProfilePage({me,skills,onSave}:{me:Person;skills:Skill[];onSave:(x:{name:string;university:string;bio:string;offered:number[];wanted:number[]})=>void}) {
  const [name,setName]=useState(me.name); const [university,setUniversity]=useState(me.university); const [bio,setBio]=useState(me.bio); const [offered,setOffered]=useState<number[]>(me.offers.map(x=>x.id)); const [wanted,setWanted]=useState<number[]>(me.wants.map(x=>x.id)); const [bioBusy,setBioBusy]=useState(false);
  const toggle=(set:React.Dispatch<React.SetStateAction<number[]>>,list:number[],id:number)=>set(list.includes(id)?list.filter(x=>x!==id):list.length<12?[...list,id]:list);
  const generateBio=async()=>{setBioBusy(true);try{const d=await api<{bio:string}>('/api/profile/bio-suggest/',{method:'POST',body:JSON.stringify({offered,wanted})});setBio(d.bio);}catch{}finally{setBioBusy(false);}};
  return <section className="page-wrap profile-page"><div className="eyebrow">THE PERSON BEHIND THE SKILLS</div><h1>Your profile, <em>your story.</em></h1><p className="muted page-intro">A little context helps the right people find you.</p><form className="profile-form" onSubmit={e=>{e.preventDefault();onSave({name,university,bio,offered,wanted});}}><div className="profile-section"><div className="profile-heading"><span>01</span><div><h2>Introduce yourself</h2><p>Give fellow students a sense of who you are.</p></div></div><div className="profile-fields"><Field label="Display name" value={name} onChange={setName}/><Field label="University" value={university} onChange={setUniversity}/><label className="field full-field"><span>About you</span><textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={3}/></label><button type="button" className="quiet-btn bio-generate" disabled={bioBusy} onClick={()=>void generateBio()}>{bioBusy?'Writing…':'✳ Draft a bio from my skills'}</button></div></div><SkillPicker title="What can you teach?" subtitle="Pick skills you can share, or describe one in your own words." skills={skills} selected={offered} onToggle={id=>toggle(setOffered,offered,id)} number="02"/><SkillPicker title="What would you love to learn?" subtitle="Explore skills and add the ones you’re curious about." skills={skills} selected={wanted} onToggle={id=>toggle(setWanted,wanted,id)} number="03"/><div className="form-submit"><span>Choose up to 12 skills in each list.</span><button className="btn btn-primary">Save my profile <span>→</span></button></div></form></section>;
}
function Field({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}) { return <label className="field"><span>{label}</span><input value={value} onChange={e=>onChange(e.target.value)} required/></label>; }
function SkillPicker({title,subtitle,skills,selected,onToggle,number}:{title:string;subtitle:string;skills:Skill[];selected:number[];onToggle:(id:number)=>void;number:string}) {
  const [q,setQ]=useState('');const [suggestion,setSuggestion]=useState('');const [suggested,setSuggested]=useState<Skill[]>([]);const [busy,setBusy]=useState(false);
  const shown=skills.filter(s=>`${s.name} ${s.category}`.toLowerCase().includes(q.toLowerCase()));
  const suggest=async()=>{setBusy(true);try{const d=await api<{skills:Skill[]}>('/api/skills/suggest/',{method:'POST',body:JSON.stringify({text:suggestion})});setSuggested(d.skills);}finally{setBusy(false);}};
  return <div className="profile-section"><div className="profile-heading"><span>{number}</span><div><h2>{title}</h2><p>{subtitle}</p></div></div><div className="skill-tools"><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search 100+ skills by name or field…"/><span>{selected.length}/12 selected</span></div><div className="skill-suggest"><input value={suggestion} onChange={e=>setSuggestion(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void suggest();}}} placeholder="e.g. I can make logos and posters"/><button type="button" className="btn btn-outline small-btn" disabled={busy||!suggestion.trim()} onClick={()=>void suggest()}>{busy?'Finding tags…':'Suggest tags ✳'}</button></div>{suggested.length>0&&<div className="suggested-tags"><span>Suggested tags</span>{suggested.map(s=><button type="button" key={s.id} onClick={()=>onToggle(s.id)} className={selected.includes(s.id)?'picked':''}>{selected.includes(s.id)?'✓ ': '+ '}{s.name}</button>)}</div>}<div className="skill-picks">{shown.map(skill=><label className={`skill-pick ${selected.includes(skill.id)?'picked':''}`} key={skill.id}><input type="checkbox" checked={selected.includes(skill.id)} onChange={()=>onToggle(skill.id)}/><span>{skill.name}<small>{skill.category}</small></span><i>+</i></label>)}{shown.length===0&&<p>No skills found. Try a related term or describe it above.</p>}</div></div>;
}
function Empty({text}:{text:string}) { return <div className="empty"><div>⟷</div><h3>No one by that name yet.</h3><p>{text}</p></div>; }

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
