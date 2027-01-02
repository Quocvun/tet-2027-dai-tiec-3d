import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MODES,PRIZE_POINTS,PRIZES,RACE_LENGTH} from './festival-state.js';
const CHAPTERS=[
  ['countdown','Đếm ngược 2027'],['river','Pháo hoa bên sông'],['mc','MC Anh Dê'],
  ['flowers','Đường hoa xuân'],['tribute','Lễ tưởng niệm'],['catch','Hứng Lộc'],
  ['pigs','Đập Heo Đất'],['race','Đua Thuyền Hoa'],['wheel','Vòng Quay May Mắn'],
  ['awards','Lễ trao giải'],['lanterns','Thả đèn hoa đăng']
];
function Ornament() {
  return <svg className="celestial" viewBox="0 0 600 600" aria-hidden="true">
    <g fill="none" stroke="currentColor">
      {[205,245,257].map(r=><circle key={r} cx="300" cy="300" r={r} strokeOpacity=".3"/>)}
      {Array.from({length:120},(_,i)=><path key={i} d={'M300 '+(i%5===0?36:42)+'V48'} transform={'rotate('+i*3+' 300 300)'} strokeOpacity={i%5===0?.65:.25}/>)}
      <ellipse cx="300" cy="300" rx="282" ry="133" transform="rotate(-23 300 300)" strokeOpacity=".22"/>
      <ellipse cx="300" cy="300" rx="282" ry="133" transform="rotate(23 300 300)" strokeOpacity=".15"/>
    </g>
    <g className="orbit-sparks" fill="currentColor">
      {[0,60,120,180,240,300].map(a=><path key={a} d="M300 24l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" transform={'rotate('+a+' 300 300)'}/>)}
    </g>
  </svg>;
}
function Portrait({photo}) {
  return <figure className="portrait"><Ornament/><div className="frame">
    <img src={photo} alt="Chân dung Chủ tịch Hồ Chí Minh"/>
    {['tl','tr','br','bl'].map(p=><svg key={p} className={'corner '+p} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M2 46V2H46M7 31V7H31M9 23C18 23 23 18 23 9M3 35C12 30 16 21 20 17" fill="none" stroke="currentColor" strokeWidth="1.6"/>
    </svg>)}
  </div><figcaption>✦ &nbsp; Chủ tịch Hồ Chí Minh &nbsp; ✦</figcaption></figure>;
}
function Wipe({kind}) {
  return <div className={'sequence-wipe wipe-'+kind} aria-hidden="true">
    <div className="wipe-art">
      {kind==='petals'?Array.from({length:30},(_,i)=><i className="wipe-petal" key={i} style={{'--i':i,'--x':(i*37)%100+'%','--y':(i*61)%100+'%'}}/>):
      <svg viewBox="0 0 600 600"><g transform="translate(300 300)" fill="none" stroke="currentColor">
        {kind==='book'?<><path d="M0 -190L-220 -235V180L0 225 220 180V-235Z"/><path d="M0 -190V225M-200 -200L-20 -160M20 -160L200 -200"/></>:
        <>{[70,125,185,238,250].map(r=><circle key={r} r={r}/>)}
        {Array.from({length:16},(_,i)=><path key={i} d="M0 -25C-55 -80 -40 -170 0 -230C40 -170 55 -80 0 -25Z" transform={'rotate('+i*22.5+')'}/>)}</>}
      </g></svg>}
    </div>
  </div>;
}
function App() {
  const defaultPhoto=window.PARTY_ASSETS?.portrait||'./assets/ho-chi-minh.jpg';
  const [phase,setPhase]=useState(window.partyStatus||'loading');
  const [hud,setHud]=useState(window.partyHud||{});
  const [number,setNumber]=useState(''),[muted,setMuted]=useState(false);
  const [photo,setPhoto]=useState(defaultPhoto),[error,setError]=useState('');
  const [name,setName]=useState(''),[wish,setWish]=useState(''),[sent,setSent]=useState(false);
  const [wishOpen,setWishOpen]=useState(false),[sentWish,setSentWish]=useState(''),[sentName,setSentName]=useState('');
  const [mode,setMode]=useState('classic');
  const [graphics,setGraphics]=useState('auto');
  const [menuOpen,setMenuOpen]=useState(false);
  const [touchNote,setTouchNote]=useState('');
  const input=useRef(null),urlRef=useRef(''),request=useRef(0);
  useEffect(()=>{
    let touchTimer=0;
    const change=()=>{
      const next=window.partyStatus;setPhase(next);setNumber(window.partyNumber||'');
      if(next==='lanterns'){setWishOpen(false);window.party?.setWishHold(false);setSent(false);}
      if(next==='end'){setWishOpen(true);window.party?.setWishHold(false);setSent(false);}
    };
    const update=()=>setHud(window.partyHud||{});
    const onTouch=e=>{
      clearTimeout(touchTimer);
      setTouchNote('✦ '+String(e.detail||'Vạn sự như ý'));
      touchTimer=setTimeout(()=>setTouchNote(''),2600);
    };
    addEventListener('party-status',change);addEventListener('party-hud',update);addEventListener('lantern-touch',onTouch);
    window.partyPhoto=defaultPhoto;change();update();
    return ()=>{clearTimeout(touchTimer);removeEventListener('party-status',change);removeEventListener('party-hud',update);
      removeEventListener('lantern-touch',onTouch);request.current++;if(urlRef.current)URL.revokeObjectURL(urlRef.current);};
  },[]);
  function choose(e) {
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    const id=++request.current;
    if(!/^image\/(jpeg|png|webp|avif|gif)$/i.test(file.type)||file.size>15*1024*1024) {
      setError('Chọn ảnh JPG, PNG, WebP, AVIF hoặc GIF dưới 15 MB.');return;
    }
    const url=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{if(id!==request.current){URL.revokeObjectURL(url);return;}
      if(urlRef.current)URL.revokeObjectURL(urlRef.current);urlRef.current=url;
      window.partyPhoto=url;setPhoto(url);setError('');};
    im.onerror=()=>{URL.revokeObjectURL(url);if(id===request.current)setError('Không đọc được ảnh này.');};im.src=url;
  }
  const intro=['loading','ready'].includes(phase);
  const game=['catch','pigs','race','wheel'].includes(phase);
  const labels={catch:'Hứng Lộc',pigs:'Đập Heo Đất',race:'Đua Thuyền Hoa',wheel:'Vòng Quay May Mắn'};
  const gameQuestions={
    catch:['Trò chơi 1 · Hứng Lộc','Bạn đã sẵn sàng hứng bao lì xì và tiền vàng đầu xuân 2027 chưa?'],
    pigs:['Trò chơi 2 · Đập Heo Đất','Bạn đã sẵn sàng đập heo đất vàng may mắn từ trong các ô tròn chưa?'],
    race:['Trò chơi 3 · Đua Thuyền Hoa','Bạn đã sẵn sàng cầm lái thuyền rồng vượt sóng về đích chưa?'],
    wheel:['Trò chơi 4 · Vòng Quay May Mắn','Bạn đã sẵn sàng quay vòng quay tài lộc đầu năm mới chưa?']
  };
  const titles={flowers:'Đường hoa xuân',awards:'Lễ trao giải',lanterns:'Thả đèn hoa đăng',
    closing:'Chúc mừng năm mới',end:'Hẹn một mùa xuân mới'};
  const hints={catch:'Di chuyển giỏ hứng lì xì & tiền vàng · Né đồng hồ deadline',pigs:'Chạm vào heo đang trồi lên · Có thể dùng phím 1–9',
    race:'Kéo ngang hoặc dùng ← → / A D · Qua cổng vàng, né khúc gỗ',
    wheel:'Chạm vào vòng quay hoặc bấm Quay để thử vận đầu năm'};
  const mailto=(message=wish,sender=name)=>{
    const subject=encodeURIComponent('Lời chúc năm mới 2027');
    const body=encodeURIComponent('Tên người gửi: '+(sender.trim()||'Người chơi')+'\n\nLời chúc:\n'+message.trim()+'\n\nChúc mừng năm mới 2027!');
    return 'https://mail.google.com/mail/?view=cm&fs=1&to=phannguyenquocv%40gmail.com&su='+subject+'&body='+body;
  };
  const openWish=()=>{setSent(false);setWishOpen(true);window.party?.setWishHold(true);};
  const continueLanterns=()=>{setWishOpen(false);window.party?.setWishHold(false);};
  const submitLantern=e=>{
    e.preventDefault();
    if(window.party?.wish(wish)) {
      setSentWish(wish.trim());setWish('');setSent(true);setWishOpen(false);window.party?.setWishHold(false);
    }
  };
  const submitGreeting=e=>{
    e.preventDefault();
    if(window.party?.wish(wish)) {
      const message=wish.trim(),sender=name.trim()||'Người chơi',href=mailto(message,sender);
      window.open(href,'_blank','noopener,noreferrer');
      setSentWish(message);setSentName(sender);setWish('');setSent(true);
    }
  };
  const replay=()=>{setSent(false);setWish('');window.party?.reset();};
  return <main className={'stage phase-'+phase}>
    <div className="top-controls">
      {!intro&&phase!=='scene-transition'&&<>
        <button className="ctrl-btn" type="button" onClick={()=>window.party?.togglePause()}
          aria-label={hud.paused?'Tiếp tục':'Tạm dừng'}>{hud.paused?'▶ Tiếp tục':'⏸ Tạm dừng'}</button>
        {!['closing','end'].includes(phase)&&<button className="ctrl-btn" type="button"
          onClick={()=>window.party?.nextStage()}>Cảnh sau →</button>}
      </>}
      {phase!=='loading'&&<div className="chapter-wrap">
        <button className="ctrl-btn" type="button" aria-expanded={menuOpen}
          onClick={()=>setMenuOpen(v=>!v)}>Sự kiện ▾</button>
        {menuOpen&&<div className="chapter-menu" role="menu">
          {CHAPTERS.map(([id,label])=><button key={id} type="button" role="menuitem"
            className={hud.stageId===id?'active':''}
            onClick={()=>{setMenuOpen(false);window.party?.setMode(mode);window.party?.setName(name);window.party?.setGraphics(graphics);window.party?.jumpTo(id);}}>
            {label}</button>)}
          {!intro&&<button type="button" role="menuitem" className="reset-item"
            onClick={()=>{setMenuOpen(false);window.party?.reset();}}>↺ Về màn mở đầu</button>}
        </div>}
      </div>}
      <button className="sound" type="button" onClick={()=>{setMuted(!muted);window.party?.mute(!muted);}}
        aria-label={muted?'Bật âm thanh':'Tắt âm thanh'} aria-pressed={muted}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/>
          {muted?<path d="M16 9l6 6m0-6l-6 6"/>:<path d="M16 8a5 5 0 010 8M19 5a9 9 0 010 14"/>}</svg>
      </button>
    </div>
    {intro&&<section className="intro" aria-label="Mở màn">
      <div className="heading"><div className="eyebrow"><i/> ĐẠI TIỆC ĐIỆN ẢNH 3D <i/></div><h1>Chào năm mới <strong>2027</strong></h1></div>
      <Portrait photo={photo}/>
      <div className="actions">
        <button className="start" disabled={phase==='loading'} onClick={()=>{
          window.party?.setMode(mode);window.party?.setName(name);window.party?.setGraphics(graphics);window.party?.start();
        }}>{phase==='loading'?'Đang tải…':'Bắt đầu'} <span aria-hidden="true">→</span></button>
        <button className="photo-choice" onClick={()=>input.current?.click()}>Đổi ảnh từ máy (tùy ý)</button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" hidden onChange={choose}/>
        {error&&<small role="alert">{error}</small>}
      </div>
      <form className="name-entry" onSubmit={e=>e.preventDefault()}>
        <input aria-label="Tên người chơi" placeholder="Tên người chơi (tùy chọn)" maxLength={20} value={name}
          onChange={e=>{setName(e.target.value);window.party?.setName(e.target.value);}}/>
      </form>
      <div className="mode-picker" role="group" aria-label="Chế độ chơi">
        {Object.entries(MODES).map(([key,value])=><button key={key} type="button" disabled={phase==='loading'} aria-pressed={mode===key}
          onClick={()=>{setMode(key);window.party?.setMode(key);}}>{value.label}</button>)}
      </div>
      {window.party?.isFlat?<div className="graphics-picker">Canvas dự phòng</div>:<label className="graphics-picker">Đồ họa
        <select value={graphics} disabled={phase==='loading'} onChange={e=>{
          setGraphics(e.target.value);window.party?.setGraphics(e.target.value);
        }}>
          <option value="auto">Tự động</option><option value="high">Cao</option><option value="light">Nhẹ</option>
        </select>
      </label>}
      <a className="credit" href="https://commons.wikimedia.org/wiki/File:Ho_Chi_Minh_1946.jpg" target="_blank" rel="noreferrer">Nguồn ảnh</a>
    </section>}
    {['countdown','celebrate','river'].includes(phase)&&<section className={'count-ui '+(phase==='river'?'river-ui':phase==='celebrate'?'celebrate-ui':'')}>
      <div className="count-heading"><div className="eyebrow"><i/> {phase==='river'?'ĐÊM GIAO THỪA':'celebrate'===phase?'XUÂN ĐINH MÙI · 2027':'KHOẢNH KHẮC GIAO THỪA'} <i/></div>
      <h2>{phase==='river'?'Đêm hội bên sông':phase==='celebrate'?'Chúc mừng năm mới 2027':'Đếm ngược'}</h2>
      <p className="communal-greeting">{phase==='celebrate'?'Vạn sự như ý · An khang thịnh vượng · Đón ánh bình minh 2027':'Chúc mọi người năm 2027 bình an, mạnh khỏe và tràn đầy niềm vui'}</p></div>
    </section>}
    {phase==='mc'&&<section className="story-caption"><div className="eyebrow"><i/> MC ANH DÊ <i/></div>
      <p key={hud.line}>{hud.line}</p></section>}
    {phase==='flowers'&&<section className="scene-title"><div className="eyebrow"><i/> SẮC XUÂN 2027 <i/></div><h2>Đường hoa xuân</h2></section>}
    {phase==='tribute'&&<section className="tribute">
      <h2>Đời đời nhớ ơn Chủ tịch Hồ Chí Minh</h2>
      <div className="tribute-timeline" aria-label="Một số dấu mốc lịch sử">
        <p><b>5/6/1911</b><span>Rời Tổ quốc tìm con đường cứu nước</span></p>
        <p><b>2/9/1945</b><span>Đọc Tuyên ngôn Độc lập tại Quảng trường Ba Đình</span></p>
        <p><b>1890–1969</b><span>Tưởng nhớ cuộc đời cống hiến cho độc lập, tự do và hạnh phúc của nhân dân</span></p>
      </div>
    </section>}
    {game&&<section className="game-ui">
      <div className="game-top"><div className="eyebrow">TRÒ CHƠI 3D</div><h2>{labels[phase]}</h2>
        {!hud.awaitingStart&&<div className="game-stats"><span>{hud.seconds}s</span><span>{phase==='wheel'?'Vòng quay':'Điểm '+hud.score}</span>
          {phase==='catch'&&<span>Combo {hud.combo||0}</span>}
          {phase==='catch'&&hud.fever&&<span className="achieved-tag">✦ Mai Vàng ×2</span>}
          {phase==='pigs'&&<span>Combo {hud.pigCombo||0}</span>}
          {phase==='race'&&<span>Cổng {hud.race?.hits||0}/9</span>}
          {hud.won&&<span className="achieved-tag">✦ Đã đạt</span>}</div>}
        {!hud.awaitingStart&&hud.target>0&&<div className="objective"><span>Mục tiêu {Math.min(hud.score||0,hud.target)}/{hud.target}</span>
          <i><b style={{width:Math.min(100,(hud.score||0)/hud.target*100)+'%'}}/></i></div>}
        {!hud.awaitingStart&&phase==='race'&&<div className="objective"><span>{hud.race?.distance||0}/{RACE_LENGTH} m · {hud.race?.speed||0} m/s</span>
          <i><b style={{width:Math.min(100,(hud.race?.distance||0)/RACE_LENGTH*100)+'%'}}/></i></div>}
      </div>
      {hud.awaitingStart&&<div className="game-ready-card" role="dialog" aria-label={labels[phase]}>
        <div className="eyebrow"><i/> {gameQuestions[phase][0]} <i/></div>
        <p className="ready-question">{gameQuestions[phase][1]}</p>
        <p className="ready-rules">{hints[phase]}</p>
        <div className="ready-actions">
          <button type="button" className="start" onClick={()=>window.party?.startGame()}>Bắt đầu chơi <span aria-hidden="true">→</span></button>
          <button type="button" className="later" onClick={()=>window.party?.skipGame()}>Bỏ qua trò chơi này</button>
        </div>
      </div>}
      {!hud.awaitingStart&&hud.note&&<div className="game-note">{hud.note}</div>}
      {!hud.awaitingStart&&hud.celebrating&&<div className="game-win" role="status">✦ {phase==='wheel'?'Trúng lời chúc':phase==='race'?'Về đích':'Đạt mục tiêu'} ✦</div>}
      {!hud.awaitingStart&&<div className="game-hint">{phase==='wheel'&&hud.prize?'Kết quả · '+hud.prize+' (+'+(PRIZE_POINTS[PRIZES.indexOf(hud.prize)]||15)+' điểm)':hints[phase]}</div>}
      {!hud.awaitingStart&&phase==='wheel'&&!hud.spinning&&!hud.prize&&<button className="spin-button" onClick={()=>window.party?.spin()}>Quay</button>}
    </section>}
    {phase==='awards'&&<section className="awards-ui"><div className="eyebrow"><i/> VINH DANH <i/></div>
      <h2>Lễ trao giải</h2>
      <div className="round-results">{Object.entries({catch:'Lộc',pigs:'Heo',race:'Thuyền',wheel:'Vòng quay'}).map(([key,label])=>
        <span key={key} className={hud.results?.[key]?.won?'achieved':''}
          title={hud.results?.[key]?.won?'Đã đạt mục tiêu':'Chưa đạt mục tiêu'}>
          {hud.results?.[key]?.won?'✦ ':'○ '}{label} · {hud.results?.[key]?.score||0} · {hud.results?.[key]?.won?'Đạt':'Chưa đạt'}</span>)}</div>
      <div className="board">{hud.board?.map((v,i)=><div key={i}><b>{i+1}</b><span>{v.name}</span><strong>{v.score}</strong></div>)}</div>
    </section>}
    {phase==='lanterns'&&<section className="lantern-ui">
      <div className="lantern-top"><div className="eyebrow"><i/> LỜI CHÚC ĐẦU NĂM <i/></div>
        <h2>Thả đèn hoa đăng</h2>
        <p className="lantern-sub">Chạm trực tiếp vào lồng đèn 3D đang bay lên để nhận lộc xuân</p>
        {touchNote&&<div className="lantern-toast" role="status">{touchNote}</div>}
      </div>
      <div className="lantern-dock">
        {!wishOpen&&<div className="wish-question">
          <p>Bạn có muốn viết lời chúc lên lồng đèn rồi thả bay lên trời không?</p>
          <div className="lantern-btn-row">
            <button type="button" className="lantern-release-btn" onClick={openWish}>Có, viết lời thả lồng đèn</button>
            <button type="button" className="lantern-next-btn" onClick={()=>window.party?.nextStage()}>Sang phần Lời chúc năm mới →</button>
          </div>
          {sent&&<small className="lantern-sent" role="status">✦ Lồng đèn mang lời chúc “{sentWish}” đã bay lên bầu trời!</small>}
        </div>}
        {wishOpen&&<form className="lantern-form" onSubmit={submitLantern}>
          <label className="wish-message">Lời chúc khắc lên lồng đèn
            <textarea value={wish} onChange={e=>setWish(e.target.value)} maxLength={60}
              aria-label="Lời chúc lên lồng đèn" placeholder="Viết lời chúc để thả lồng đèn lên trời…" required rows={2}/>
          </label>
          <small className="wish-count" aria-live="polite">{wish.length}/60 ký tự</small>
          <div className="lantern-btn-row">
            <button type="submit" className="lantern-release-btn">Thả lồng đèn lên trời ↑</button>
            <button type="button" className="later" onClick={continueLanterns}>Đóng</button>
          </div>
        </form>}
      </div>
    </section>}
    {['closing','end'].includes(phase)&&<section className="wish-ui">
      <div className="eyebrow"><i/> {phase==='closing'?'KHOẢNH KHẮC CUỐI NĂM':'GỬI LỜI CHÚC NĂM MỚI'} <i/></div>
      <h2>{titles[phase]}</h2>
      <p className="wish-blessing">{phase==='closing'
        ?'Cảm ơn bạn đã cùng đi qua đêm hội 3D. Những chiếc đèn hoa đăng đang bay lên cao; giờ hãy chuyển sang phần viết lời chúc riêng cho năm mới 2027.'
        :'Chúc mọi người năm mới an khang, nhiều sức khỏe, gia đình sum vầy và đạt được mọi điều mong ước trong năm Đinh Mùi 2027!'}</p>
      {phase==='closing'&&<button type="button" className="newyear-open-btn" onClick={()=>window.party?.showWishForm()}>
        Mở thiệp gửi lời chúc năm mới <span aria-hidden="true">→</span>
      </button>}
      {phase==='end'&&<>
        <form onSubmit={submitGreeting}><label className="wish-name">Tên của bạn
          <input value={name} onChange={e=>{setName(e.target.value);window.party?.setName(e.target.value);setSent(false);}} maxLength={20}
            aria-label="Tên của bạn" placeholder="Tên người gửi" required/>
        </label><label className="wish-message">Lời chúc năm mới gửi mọi người
          <textarea value={wish} onChange={e=>{setWish(e.target.value);setSent(false);}} maxLength={60}
            aria-label="Lời chúc của bạn" placeholder="Viết lời chúc năm mới của bạn…" required rows={2}/>
        </label><small className="wish-count" aria-live="polite">{wish.length}/60 ký tự</small>
        <button type="submit" className="newyear-send-btn">Gửi lời chúc năm mới ✉</button></form>
        {sent&&<small role="status">Lời chúc đã được chuẩn bị. Bấm Gửi trong ứng dụng thư để hoàn tất.</small>}
        {sent&&<a className="mail-fallback" href={mailto(sentWish,sentName)} target="_blank" rel="noreferrer">Mở lại bản nháp email</a>}
        <button className="start replay" onClick={replay}>Xem lại từ đầu <span aria-hidden="true">↻</span></button>
      </>}
    </section>}
    {phase==='scene-transition'&&<Wipe kind={window.partyWipe||'light'}/>}
    <div className="sr" role="status" aria-live="polite">{phase==='countdown'?number:labels[phase]||titles[phase]||''}</div>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
