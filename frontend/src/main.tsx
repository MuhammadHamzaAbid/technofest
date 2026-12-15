import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

type Skill = { id: number; name: string; category: string };
type Person = { id: number; name: string; username: string; email: string; university: string; bio: string; offers: Skill[]; wants: Skill[]; score?: number; mutual?: boolean };
type Exchange = { id: number; other: string; otherId: number; otherInitial: string; iTeach: string; iLearn: string; status: string; incoming: boolean; date: string };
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
  const [page, setPage] = useState<Page>('overview');
  const [selectedPerson, setSelectedPerson] = useState<number | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [counts, setCounts] = useState({ pending: 0, accepted: 0, completed: 0 });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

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
      setSession(s); setPage(signup ? 'profile' : 'overview');
      await Promise.all([refreshPeople(), refreshExchanges(), api<{ skills: Skill[] }>('/api/skills/').then(d => setSkills(d.skills))]);
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  };
  const logout = async () => { await api('/api/logout/', { method: 'POST' }); setSession({ authenticated: false }); setPage('overview'); };
  const openSwap = (id: number) => { setSelectedPerson(id); setPage('swap'); };
  const requestSwap = async () => {
    if (!selectedPerson) return;
    setBusy(true);
    try { await api('/api/exchanges/', { method: 'POST', body: JSON.stringify({ personId: selectedPerson }) }); setNotice('Your exchange invitation is on its way.'); setPage('exchanges'); await refreshExchanges(); }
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
  if (!session.authenticated || !session.profile) return <Auth onEnter={enter} busy={busy} notice={notice} />;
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
function Brand() { return <a className="brand"><span className="brand-mark">s<span>↗</span></span><span>skill<span className="brand-soft">swap</span><small>LEARN IN BOTH DIRECTIONS</small></span></a>; }

function Auth({ onEnter, busy, notice }: { onEnter: (u: string, p: string, s?: {name:string;email:string}) => Promise<void>; busy: boolean; notice: string }) {
  const [signup, setSignup] = useState(false);
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [name, setName] = useState(''); const [email, setEmail] = useState('');
  const submit = (e: FormEvent) => { e.preventDefault(); void onEnter(username, password, signup ? { name, email } : undefined); };
  return <div className="auth-page"><div className="auth-topline"><Brand/><span className="campus-chip"><i/> AIR UNIVERSITY · KARACHI CAMPUS</span></div><div className="auth-wrap"><section className="auth-side"><div className="eyebrow">STUDENT-TO-STUDENT LEARNING</div><h1>Trade what you know<br/>for what you’re <em>curious about.</em></h1><p>Learn graphic design from a peer. Teach Python in return. No fees, just an honest exchange.</p><ExchangeIllustration/><div className="auth-side-foot"><span>✳</span> Every student has something worth sharing.</div></section><section className="auth-form"><div className="auth-form-mark">↗</div><div className="eyebrow">{signup ? 'MAKE YOURSELF AT HOME' : 'YOUR CAMPUS LEARNING CIRCLE'}</div><h2>{signup ? 'Join the circle.' : 'Welcome back.'}</h2><p className="muted">{signup ? 'Create your account and share what you know.' : 'Your next skill could be one conversation away.'}</p>{notice && <div className="inline-error">{notice}</div>}<form onSubmit={submit}>{signup && <><label>Your name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Ayesha Khan" autoComplete="name" required/><label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@university.edu" autoComplete="email" required/></>}<label>Username</label><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Your campus username" autoComplete="username" required/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder={signup?'At least 8 characters':'Your password'} autoComplete={signup?'new-password':'current-password'} required/><button className="btn btn-primary full" disabled={busy}>{busy ? 'One moment…' : signup ? 'Create your profile' : 'Log in'} <span>→</span></button></form><div className="form-foot">{signup ? 'Already a member?' : 'New to the exchange?'} <button onClick={()=>setSignup(!signup)}>{signup?'Log in':'Create an account'}</button></div>{!signup && <div className="demo-hint"><span>TRY THE DEMO</span><b>student_a</b><i>/</i><b>skillswap123</b></div>}<div className="auth-promise"><span>◈</span> No payments. No credits. Just skill for skill.</div></section></div><footer className="auth-footer"><span>SKILLSWAP</span><span>AIRICE ’26 · VIBE CODING CHALLENGE</span><span>LEARN IN BOTH DIRECTIONS ↗</span></footer></div>;
}

function ExchangeIllustration() {
  return <div className="exchange-illustration"><div className="exchange-glow"/><div className="exchange-orbit orbit-one"/><div className="exchange-orbit orbit-two"/><div className="exchange-card card-ayesha"><div className="exchange-card-head"><span className="mini-avatar warm">A</span><span><b>Ayesha</b><small>SHARES WHAT SHE KNOWS</small></span><i>01</i></div><div className="exchange-skill">Graphic<br/><em>design</em></div><div className="exchange-chip">✳ CAN TEACH</div></div><div className="exchange-card card-hamza"><div className="exchange-card-head"><span className="mini-avatar mint">H</span><span><b>Hamza</b><small>LEARNING BY MAKING</small></span><i>02</i></div><div className="exchange-skill">Python<br/><em>programming</em></div><div className="exchange-chip">✳ CAN TEACH</div></div><div className="exchange-cross"><span>↗</span><i/><span>↙</span></div><div className="exchange-caption"><span>ONE GOOD SWAP</span><b>Both leave with something new.</b></div><div className="exchange-sticker">NO<br/>MONEY<br/>NEEDED</div></div>;
}

function Overview({ me, people, counts, onExplore, onProfile, onSwap }: { me: Person; people: Person[]; counts: {pending:number;accepted:number;completed:number}; onExplore:()=>void; onProfile:()=>void; onSwap:(id:number)=>void }) {
  return <section className="page-wrap"><div className="welcome-row"><div><div className="eyebrow">MONDAY, YOUR CAMPUS COMMUNITY</div><h1>Make room for <em>something new.</em></h1><p className="muted">Your skills can take someone further. Theirs can do the same for you.</p></div><button onClick={onProfile} className="btn btn-outline">Tune your profile <span>↗</span></button></div><section className="hero-band"><div className="hero-copy"><div className="hero-tag"><span>✳</span> THE SKILL EXCHANGE</div><h2>Give a little.<br/>Grow a <em>lot.</em></h2><p>One conversation can unlock a whole new way of thinking. What are you ready to learn?</p><button onClick={onExplore} className="btn btn-cream">Find your person <span>→</span></button></div><div className="hero-visual"><div className="skill-note note-one"><span>YOU TEACH</span><b>{me.offers[0]?.name || 'Your skills'}</b><i>↗</i></div><div className="swap-symbol">⤴<span>⤵</span></div><div className="skill-note note-two"><span>YOU LEARN</span><b>{me.wants[0]?.name || 'Something new'}</b><i>↗</i></div><div className="hero-stamp">SKILLS<br/>GO BOTH<br/>WAYS</div><div className="hero-squiggle">↗</div></div><div className="hero-index">01 — 04</div></section><div className="section-head"><div><div className="eyebrow">A LITTLE MOMENTUM</div><h2>Your exchange rhythm</h2></div></div><div className="stat-strip"><Stat label="Waiting in the wings" count={counts.pending} state="pending"/><Stat label="Ready to begin" count={counts.accepted} state="accepted"/><Stat label="Little wins, collected" count={counts.completed} state="completed"/></div><div className="section-head match-head"><div><div className="eyebrow">GOOD THINGS START HERE</div><h2>People you might click with</h2></div><button className="text-link" onClick={onExplore}>All your matches ↗</button></div><div className="person-grid">{people.slice(0,3).map(p=><PersonCard key={p.id} person={p} onClick={()=>onSwap(p.id)}/>)}{people.length===0&&<Empty text="Add skills to your profile to find people to learn with."/>}</div><div className="closing-note"><span>✳</span><p>There’s no such thing as a one-way education.<br/><b>Everyone’s a teacher. Everyone’s a student.</b></p></div></section>;
}
function Stat({label,count,state}:{label:string;count:number;state:string}) { return <div className="stat"><span>{label}</span><b>{String(count).padStart(2,'0')}</b><small>{state}</small></div>; }
function PersonCard({person,onClick}:{person:Person;onClick:()=>void}) { return <article className="person-card"><div className="person-top"><div className="portrait">{person.name.slice(0,1)}</div><div className={`match-badge ${person.mutual?'perfect':''}`}><b>{person.score??0}</b><small>{person.mutual?'GREAT FIT':person.score?'POSSIBLE':'NEW'}</small></div></div><div className="person-info"><h3>{person.name}</h3><div className="person-school">{person.university}</div><p>{person.bio||'Curious, collaborative, and ready to share.'}</p><SkillLine label="CAN TEACH" skills={person.offers}/><SkillLine label="HOPES TO LEARN" skills={person.wants}/></div><button className="card-link" onClick={onClick}>See how you could swap <span>↗</span></button></article>; }
function SkillLine({label,skills}:{label:string;skills:Skill[]}) { return <div className={`person-skill ${label.startsWith('HOPES')?'wants':''}`}><span>{label}</span><b>{skills.slice(0,2).map(x=>x.name).join(', ')||'Still adding skills'}</b></div>; }
function PeoplePage({title,subtitle,people,onSwap,onFilter,explain=false}:{title:string;subtitle:string;people:Person[];onSwap:(id:number)=>void;onFilter:(q?:string,c?:string)=>Promise<void>;explain?:boolean}) {
  const [q,setQ]=useState(''); const [category,setCategory]=useState(''); const [categories,setCategories]=useState<string[]>([]);
  useEffect(()=>{api<{categories:string[]}>('/api/people/').then(d=>setCategories(d.categories)).catch(()=>{});},[]);
  const submit=(e:FormEvent)=>{e.preventDefault();void onFilter(q,category);};
  return <section className="page-wrap"><div className="eyebrow">{explain?'THE RIGHT SKILLS, IN THE RIGHT PEOPLE':'A CAMPUS FULL OF POSSIBILITY'}</div><h1>{title.includes('next teacher')?<>Find your <em>next teacher.</em></>:<>Where paths <em>cross.</em></>}</h1><p className="muted page-intro">{subtitle}</p>{explain&&<div className="match-explainer"><span>⟷</span><p><b>How the match score works</b><br/>Two-way skills fit scores highest. A one-way interest still points you toward a conversation. Shared disciplines add a small boost.</p><div className="score-examples"><b>100<small>mutual</small></b><b>50<small>one-way</small></b><b>+10<small>same field</small></b></div></div>}<form className="search-bar" onSubmit={submit}><span>⌕</span><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Try Python, design, or a name…"/><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Every kind of skill</option>{categories.map(c=><option key={c}>{c}</option>)}</select><button className="btn btn-primary">Find people →</button></form><div className="result-count">{people.length} PEOPLE IN YOUR CIRCLE <span>·</span> SKILLS SHARED FREELY</div><div className="person-grid">{people.map(p=><PersonCard key={p.id} person={p} onClick={()=>onSwap(p.id)}/>)}{people.length===0&&<Empty text="Try another skill or update your profile to see matches."/>}</div></section>;
}
function SwapPage({personId,me,onBack,onRequest,busy}:{personId:number;me:Person;onBack:()=>void;onRequest:()=>void;busy:boolean}) {
  const [match,setMatch]=useState<{person:Person;score:number;mutual:boolean;explanation:string;explanationLabel:string}|null>(null); const [error,setError]=useState('');
  useEffect(()=>{api<typeof match>(`/api/people/${personId}/`).then(x=>setMatch(x)).catch(e=>setError((e as Error).message));},[personId]);
  if(!match)return <section className="page-wrap swap-page"><button className="back-link" onClick={onBack}>← Back to your matches</button><p>{error||'Putting your skills side by side…'}</p></section>;
  const other=match.person; const mySkill=me.offers.find(s=>other.wants.some(w=>w.id===s.id))||me.offers[0]; const theirSkill=other.offers.find(s=>me.wants.some(w=>w.id===s.id))||other.offers[0];
  return <section className="page-wrap swap-page"><button onClick={onBack} className="back-link">← Back to your matches</button><div className="eyebrow center">THE GOOD PART IS, YOU BOTH GROW</div><h1 className="center">A lovely <em>trade of minds.</em></h1><div className="swap-board"><div className="swap-student"><div className="portrait big">{me.name.slice(0,1)}</div><h3>{me.name} <span>YOU</span></h3><small>YOU SHARE</small><b>{mySkill?.name||'Your experience'}</b></div><div className="swap-middle"><div className="score-ring" style={{'--score':`${match.score}%`} as React.CSSProperties}><div><b>{match.score}</b><small>MATCH</small></div></div><div className="cross-arrows"><span>↗</span><i></i><span>↙</span></div><small>SKILLS GO BOTH WAYS</small></div><div className="swap-student"><div className="portrait big alt">{other.name.slice(0,1)}</div><h3>{other.name}</h3><small>THEY SHARE</small><b>{theirSkill?.name||'Their experience'}</b></div><div className="swap-you-learn">↖ <span>YOU LEARN {theirSkill?.name||'something new'}</span></div><div className="swap-they-learn"><span>THEY LEARN {mySkill?.name||'something new'}</span> ↗</div></div><div className="match-story"><div className="story-icon">✳</div><div><div className="eyebrow">{match.explanationLabel}</div><p>{match.explanation}</p></div></div>{match.mutual?<div className="center request-form"><button onClick={onRequest} disabled={busy} className="btn btn-primary">{busy?'Sending…':`Invite ${other.name.split(' ')[0]} to swap`} <span>→</span></button><small>No money changes hands. Just time, curiosity, and a little generosity.</small></div>:<div className="partial-note">A partial match can become a full swap when you both add complementary skills.</div>}</section>;
}
function ExchangesPage({items,counts,onAction}:{items:Exchange[];counts:{pending:number;accepted:number;completed:number};onAction:(id:number,a:string)=>void}) {
  const [state,setState]=useState('all'); const shown=useMemo(()=>state==='all'?items:items.filter(x=>x.status===state),[items,state]);
  return <section className="page-wrap"><div className="eyebrow">A LITTLE LEARNING GOES A LONG WAY</div><h1>Your exchange <em>story.</em></h1><p className="muted page-intro">Every request is the start of something worth learning.</p><div className="tabs">{[['all','All exchanges'],['pending','Waiting'],['accepted','Ready'],['completed','Completed']].map(([k,v])=><button key={k} className={state===k?'selected':''} onClick={()=>setState(k)}>{v}</button>)}</div><div className="exchange-list">{shown.map(item=><article className="exchange-row" key={item.id}><div className="portrait">{item.otherInitial}</div><div className="exchange-main"><div className="exchange-title"><b>{item.other}</b><span className={`status status-${item.status}`}>{item.status}</span></div><p>You share <b>{item.iTeach}</b><span className="exchange-arrow">→</span> learn <b>{item.iLearn}</b></p><small>Started {new Date(item.date).toLocaleDateString()}</small></div><div className="exchange-actions">{item.status==='pending'&&item.incoming&&<><button className="btn btn-primary small-btn" onClick={()=>onAction(item.id,'accept')}>Accept</button><button className="quiet-btn" onClick={()=>onAction(item.id,'reject')}>Decline</button></>}{item.status==='accepted'&&<button className="btn btn-outline small-btn" onClick={()=>onAction(item.id,'complete')}>Mark complete ✓</button>}</div></article>)}{shown.length===0&&<Empty text="No exchanges in this chapter yet. Meet someone in Discover and suggest a skill swap."/>}</div><div className="exchange-summary"><b>{counts.pending}</b> waiting <b>{counts.accepted}</b> ready <b>{counts.completed}</b> completed</div></section>;
}
function ProfilePage({me,skills,onSave}:{me:Person;skills:Skill[];onSave:(x:{name:string;university:string;bio:string;offered:number[];wanted:number[]})=>void}) {
  const [name,setName]=useState(me.name); const [university,setUniversity]=useState(me.university); const [bio,setBio]=useState(me.bio); const [offered,setOffered]=useState<number[]>(me.offers.map(x=>x.id)); const [wanted,setWanted]=useState<number[]>(me.wants.map(x=>x.id));
  const toggle=(set:React.Dispatch<React.SetStateAction<number[]>>,list:number[],id:number)=>set(list.includes(id)?list.filter(x=>x!==id):list.length<5?[...list,id]:list);
  return <section className="page-wrap profile-page"><div className="eyebrow">THE PERSON BEHIND THE SKILLS</div><h1>Your profile, <em>your story.</em></h1><p className="muted page-intro">A little context helps the right people find you.</p><form className="profile-form" onSubmit={e=>{e.preventDefault();onSave({name,university,bio,offered,wanted});}}><div className="profile-section"><div className="profile-heading"><span>01</span><div><h2>Introduce yourself</h2><p>Give fellow students a sense of who you are.</p></div></div><div className="profile-fields"><Field label="Display name" value={name} onChange={setName}/><Field label="University" value={university} onChange={setUniversity}/><label className="field full-field"><span>About you</span><textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={3}/></label></div></div><SkillPicker title="What can you teach?" subtitle="Pick skills you can share with another student." skills={skills} selected={offered} onToggle={id=>toggle(setOffered,offered,id)} number="02"/><SkillPicker title="What would you love to learn?" subtitle="The beginnings of a great match." skills={skills} selected={wanted} onToggle={id=>toggle(setWanted,wanted,id)} number="03"/><div className="form-submit"><span>Keep your profile honest and curious.</span><button className="btn btn-primary">Save my profile <span>→</span></button></div></form></section>;
}
function Field({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}) { return <label className="field"><span>{label}</span><input value={value} onChange={e=>onChange(e.target.value)} required/></label>; }
function SkillPicker({title,subtitle,skills,selected,onToggle,number}:{title:string;subtitle:string;skills:Skill[];selected:number[];onToggle:(id:number)=>void;number:string}) { return <div className="profile-section"><div className="profile-heading"><span>{number}</span><div><h2>{title}</h2><p>{subtitle}</p></div></div><div className="skill-picks">{skills.map(skill=><label className={`skill-pick ${selected.includes(skill.id)?'picked':''}`} key={skill.id}><input type="checkbox" checked={selected.includes(skill.id)} onChange={()=>onToggle(skill.id)}/><span>{skill.name}<small>{skill.category}</small></span><i>+</i></label>)}</div></div>; }
function Empty({text}:{text:string}) { return <div className="empty"><div>⟷</div><h3>No one by that name yet.</h3><p>{text}</p></div>; }

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
