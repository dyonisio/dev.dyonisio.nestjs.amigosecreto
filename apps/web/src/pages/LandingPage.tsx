import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon, ProductMark } from '../components/Icon';
import { Badge, Preferences } from '../components/ui';
import { APP_NAME } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import './LandingPage.css';

const STARBURST_PATH =
  'M50 3 L59 19 L76 9 L75 27 L94 26 L84 42 L99 51 L83 60 L92 77 L74 75 L73 94 L57 83 L48 98 L40 82 L22 91 L25 73 L6 73 L17 57 L2 48 L18 40 L9 22 L27 25 L28 6 L43 18 Z';

const HAVAIANAS_CHIPS = [
  '17/18 Baby',
  '19–22 Baby',
  '23/24–31/32 Kids',
  '33/34',
  '35/36',
  '37/38',
  '39/40',
  '41/42',
  '43/44',
  '45/46',
  'Baby (elástico)',
  'Slim',
  'Top',
  'Slide',
];

export default function LandingPage() {
  const { lang } = useI18n();
  const navigate = useNavigate();
  const pt = lang === 'pt-BR';

  const [demoOpened, setDemoOpened] = useState(false);
  const [email, setEmail] = useState('');

  const bursts = pt
    ? [
        { tone: 'is-pink', fill: '#ff4d8d', top: '100%', sub: 'Grátis' },
        { tone: 'is-cyan', fill: '#2da9ff', top: '17–46', sub: 'Baby ao Adulto' },
        { tone: 'is-yellow', fill: '#ffd426', top: 'SOU EU!', sub: 'Sem conta' },
        { tone: 'is-white', fill: '#ffffff', top: 'SIGILO', sub: 'Total' },
        { tone: 'is-pink', fill: '#ff4d8d', top: 'Q&A', sub: 'Anônimo' },
      ]
    : [
        { tone: 'is-pink', fill: '#ff4d8d', top: '100%', sub: 'Free' },
        { tone: 'is-cyan', fill: '#2da9ff', top: '17–46', sub: 'Baby to Adult' },
        { tone: 'is-yellow', fill: '#ffd426', top: 'THAT’S ME', sub: 'Guest OK' },
        { tone: 'is-white', fill: '#ffffff', top: 'SECRET', sub: 'Zero leak' },
        { tone: 'is-pink', fill: '#ff4d8d', top: 'Q&A', sub: 'Anonymous' },
      ];

  const ribbon = pt
    ? [
        'BAM! AMIGO HAVAIANA',
        'WHAM! NOMES MANUAIS',
        'ZOOM! "SOU EU!" NO WHATSAPP',
        'KAPOW! PERGUNTAS ANÔNIMAS',
        'POW! SIGILO TOTAL',
      ]
    : [
        'BAM! AMIGO HAVAIANA',
        'WHAM! MANUAL NAMES',
        'ZOOM! "THAT’S ME!" LINKS',
        'KAPOW! ANONYMOUS Q&A',
        'POW! ZERO SPOILERS',
      ];

  const startWithEmail = (e: FormEvent) => {
    e.preventDefault();
    navigate('/register', { state: { email: email.trim() } });
  };

  return (
    <div className="lp">
      <header className="lp-header">
        <div className="lp-header-inner">
          <Link to="/" className="lp-brand">
            <ProductMark size={28} />
            <span>{APP_NAME}</span>
            <span className="lp-brand-issue">{pt ? 'EDIÇÃO #01' : 'ISSUE #01'}</span>
          </Link>

          <nav className="lp-nav-links" aria-label={APP_NAME}>
            <a href="#paineis">{pt ? 'Recursos' : 'Features'}</a>
            <a href="#temas">{pt ? 'Temas' : 'Themes'}</a>
            <a href="#ao-vivo">{pt ? 'Na prática' : 'Live look'}</a>
            <a href="#passos">{pt ? 'Como funciona' : 'How it works'}</a>
          </nav>

          <div className="lp-header-actions">
            <Preferences />
            <Link to="/login" className="button ghost">
              {pt ? 'Entrar' : 'Sign in'}
            </Link>
            <Link to="/register" className="button primary">
              {pt ? 'Criar sorteio' : 'Create an account'}
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* HERO + 5 STARBURSTS */}
        <section className="lp-hero">
          <div className="lp-wrap">
            <div className="lp-bursts" aria-hidden="true">
              {bursts.map((b, i) => (
                <div key={i} className={`lp-burst ${b.tone}`}>
                  <svg viewBox="0 0 100 100">
                    <path d={STARBURST_PATH} fill={b.fill} stroke="#111111" strokeWidth="3.2" />
                  </svg>
                  <span>
                    <strong>{b.top}</strong>
                    <small>{b.sub}</small>
                  </span>
                </div>
              ))}
            </div>

            <h1 className="lp-hero-title">
              {APP_NAME}:{' '}
              {pt ? (
                <>
                  SEU AMIGO SECRETO QUE <span className="lp-sticker is-yellow">DÁ SHOW!</span>
                </>
              ) : (
                <>
                  SECRET SANTA THAT <span className="lp-sticker is-yellow">POPS!</span>
                </>
              )}
            </h1>

            <p className="lp-hero-sub">
              {pt
                ? 'Feito sob medida para Amigo Havaiana e Amigo Secreto no WhatsApp. Coloque nomes manuais, deixe cada pessoa clicar em "Sou eu!", colete a numeração do chinelo e sorteie com sigilo total.'
                : 'Built for Amigo Havaiana and Secret Santa over WhatsApp. Add manual names, let everyone tap “That’s me!”, collect shoe sizes & gift tips, and run the draw with zero spoilers.'}
            </p>

            <div className="lp-hero-cta">
              <Link to="/register" className="button primary">
                <Icon name="gift" /> {pt ? 'Criar meu sorteio grátis' : 'Start my free draw'}
              </Link>
              <Link to="/login" className="button ghost">
                {pt ? 'Já tenho conta · Entrar' : 'Sign in to my account'}
              </Link>
            </div>

            {/* Papelzin interativo para testar no Hero */}
            <div className="lp-demo-slip">
              <div>
                {demoOpened ? (
                  <>
                    <strong>
                      {pt ? '🎉 VOCÊ TIROU: TIO CARLOS!' : '🎉 YOU DREW: UNCLE CARLOS!'}
                    </strong>
                    <span>
                      {pt
                        ? 'Havaiana 41/42 · Modelo Top · Azul marinho · Prefere lisa'
                        : 'Havaianas 41/42 · Top model · Navy blue · Prefers plain'}
                    </span>
                  </>
                ) : (
                  <>
                    <strong>{pt ? 'PAPELZIN DOBRADO DE EXEMPLO' : 'SAMPLE FOLDED SLIP'}</strong>
                    <span>
                      {pt
                        ? 'Clique ao lado para ver como cada amigo revela quem tirou.'
                        : 'Tap on the right to preview how each friend reveals their match.'}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                className={demoOpened ? 'ghost' : 'primary'}
                onClick={() => setDemoOpened((v) => !v)}
              >
                <Icon name={demoOpened ? 'eyeOff' : 'gift'} />
                {demoOpened ? (pt ? 'Esconder' : 'Hide') : pt ? 'Abrir papelzin!' : 'Open slip!'}
              </button>
            </div>
          </div>
        </section>

        {/* FAIXA PRETA INCLINADA */}
        <div className="lp-ribbon" aria-hidden="true">
          <div className="lp-ribbon-track">
            {ribbon.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </div>

        {/* SEÇÃO 1: PAINÉIS QUE DÃO SHOW (3 + 1 como na referência) */}
        <section id="paineis" className="lp-section">
          <div className="lp-wrap">
            <span className="lp-kicker">● {pt ? 'POR QUE PAPELZIN' : 'WHY PAPELZIN'}</span>
            <h2 className="lp-h2">
              {pt ? (
                <>
                  PAINÉIS QUE <span className="lp-sticker is-yellow">DÃO SHOW!</span>
                </>
              ) : (
                <>
                  PANELS THAT <span className="lp-sticker is-yellow">POP!</span>
                </>
              )}
            </h2>
            <p className="lp-section-sub">
              {pt
                ? 'Sem planilhas, sem papelzinho perdido e sem obrigar sua família inteira a decorar senha.'
                : 'No spreadsheets, no lost paper slips, and no forcing the whole family to remember passwords.'}
            </p>

            <div className="lp-panels-3">
              <article className="lp-panel is-pink">
                <div className="lp-panel-head">
                  <span className="lp-sound">ZOOM!</span>
                  <span className="lp-panel-num">{pt ? 'PAINEL 1' : 'PANEL 1'}</span>
                </div>
                <h3>{pt ? 'NOMES MANUAIS + "SOU EU!"' : 'MANUAL NAMES + “THAT’S ME!”'}</h3>
                <p>
                  {pt
                    ? 'Cole a lista do grupo de uma vez. Cada pessoa abre o link no WhatsApp, clica em "Sou eu!" no próprio nome e já entra direto no papelzin.'
                    : 'Paste your whole list at once. Everyone opens the link, taps “That’s me!” on their name, and jumps straight into their slip.'}
                </p>
                <div className="lp-panel-foot">
                  <span>{pt ? 'WHATSAPP PRONTO' : 'WHATSAPP READY'}</span>
                  <span>{pt ? 'LINK INDIVIDUAL OU GRUPO' : 'GROUP OR PERSONAL LINK'}</span>
                </div>
              </article>

              <article className="lp-panel is-cyan">
                <div className="lp-panel-head">
                  <span className="lp-sound">CLINK!</span>
                  <span className="lp-panel-num">{pt ? 'PAINEL 2' : 'PANEL 2'}</span>
                </div>
                <h3>
                  {pt ? 'NUMERAÇÃO DA HAVAIANA NA FICHA' : 'HAVAIANAS SIZE RIGHT ON THE SLIP'}
                </h3>
                <p>
                  {pt
                    ? 'Seletor rápido do 17/18 Baby (com elástico) e Infantil até o 45/46 Adulto, modelo preferido, cores favoritas e o que evitar — sempre atualizado para quem te tirou.'
                    : 'Quick size picker from 17/18 Baby (with strap) and Kids up to 45/46 Adult, preferred style, colors and notes — always up to date.'}
                </p>
                <div className="lp-panel-foot">
                  <span>{pt ? 'PRESET HAVAIANA' : 'HAVAIANAS PRESET'}</span>
                  <span>{pt ? 'AVISO ANTES DO SORTEIO' : 'PRE-DRAW CHECK'}</span>
                </div>
              </article>

              <article className="lp-panel is-yellow">
                <div className="lp-panel-head">
                  <span className="lp-sound">HELLO!</span>
                  <span className="lp-panel-num">{pt ? 'PAINEL 3' : 'PANEL 3'}</span>
                </div>
                <h3>{pt ? 'COM CONTA OU SEM CADASTRO' : 'WITH ACCOUNT OR GUEST LINK'}</h3>
                <p>
                  {pt
                    ? 'Quem quiser entra com e-mail ou Google. Quem preferir usa o link pessoal sem cadastro + PIN de 4 dígitos e aviso amigável para salvar o e-mail.'
                    : 'Sign in with email or Google, or jump straight in with a personal guest link + optional 4-digit PIN and easy email linking.'}
                </p>
                <div className="lp-panel-foot">
                  <span>{pt ? 'MODO HÍBRIDO' : 'HYBRID ACCESS'}</span>
                  <span>{pt ? 'PIN OPCIONAL' : 'OPTIONAL PIN'}</span>
                </div>
              </article>
            </div>

            <article className="lp-panel-wide">
              <div>
                <div className="lp-panel-head" style={{ marginBottom: 8 }}>
                  <span className="lp-sound" style={{ color: '#2da9ff' }}>
                    {pt ? 'SIGILO!' : 'SECRET!'}
                  </span>
                  <span className="lp-panel-num">{pt ? 'PAINEL 4' : 'PANEL 4'}</span>
                </div>
                <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontSize: 16 }}>
                  {pt
                    ? 'NEM O ORGANIZADOR VÊ QUEM TIROU QUEM'
                    : 'NOT EVEN THE ORGANIZER SEES OTHER MATCHES'}
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                  {pt
                    ? 'Você cria o evento, bloqueia casais ou irmãos que não podem se tirar e acompanha quem já abriu o papelzin — participando da festa sem nenhum spoiler.'
                    : 'Organize the group, block couples or siblings from drawing each other, and track who has opened their slip — without spoiling your own game.'}
                </p>
              </div>
              <div className="lp-wide-bars">
                <div className="lp-wide-bar">
                  <span>{pt ? 'Bloqueio de casais e irmãos' : 'Couple & sibling exclusions'}</span>
                  <Badge tone="success">{pt ? 'Garantido' : 'Guaranteed'}</Badge>
                </div>
                <div className="lp-wide-bar">
                  <span>
                    {pt ? 'Cartão Mostrar / Esconder anti-curioso' : 'Anti-spoiler show/hide card'}
                  </span>
                  <Badge tone="warning">{pt ? 'Sem spoiler' : 'Spoiler-free'}</Badge>
                </div>
                <div className="lp-wide-bar">
                  <span>
                    {pt ? 'Perguntas anônimas direto no grupo' : 'Built-in anonymous Q&A'}
                  </span>
                  <Badge tone="accent">{pt ? '100% secreto' : '100% secret'}</Badge>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* SEÇÃO 2: CAPAS DE HQ — ESCOLHA SEU TEMA */}
        <section id="temas" className="lp-section">
          <div className="lp-wrap">
            <span className="lp-kicker">● {pt ? 'ESCOLHA SUA EDIÇÃO' : 'CHOOSE YOUR ISSUE'}</span>
            <h2 className="lp-h2">
              {pt ? (
                <>
                  CAPAS DE HQ, <span className="lp-sticker is-pink">TEMAS PRONTOS</span>
                </>
              ) : (
                <>
                  COMIC COVERS, <span className="lp-sticker is-pink">READY THEMES</span>
                </>
              )}
            </h2>
            <p className="lp-section-sub">
              {pt
                ? 'Cada tema já configura automaticamente os campos ideais para o presente do seu grupo.'
                : 'Every theme pre-configures the exact gift fields your group needs.'}
            </p>

            <div className="lp-covers">
              {/* CAPA 1: AMARELA */}
              <article className="lp-cover is-yellow">
                <div className="lp-cover-top">
                  <span>PAPELZIN COMICS</span>
                  <span>{pt ? 'EDIÇÃO #01' : 'ISSUE #01'}</span>
                </div>
                <div className="lp-cover-hero">
                  <div className="lp-cover-meta-row">
                    <span className="lp-cover-mini-pill">{pt ? 'TRADIÇÃO' : 'CLASSIC'}</span>
                    <span className="lp-cover-badge">{pt ? 'NATAL' : 'XMAS'}</span>
                  </div>
                  <h3 className="lp-cover-title">{pt ? 'CLÁSSICO' : 'CLASSIC'}</h3>
                </div>
                <div className="lp-cover-body">
                  <div className="lp-cover-box">
                    {pt ? 'LISTA DE DESEJOS + LINKS' : 'WISHLIST + LINKS'}
                  </div>
                  <ul className="lp-cover-list">
                    <li>{pt ? 'Sugestões livres de presente' : 'Open gift suggestions'}</li>
                    <li>{pt ? 'Tamanho de roupa e calçado' : 'Clothing & shoe size'}</li>
                    <li>{pt ? 'Faixa de valor sugerida' : 'Suggested budget range'}</li>
                  </ul>
                  <Link to="/register" className="button ss-cyan-btn">
                    {pt ? 'Criar Clássico' : 'Start Classic'}
                  </Link>
                </div>
              </article>

              {/* CAPA 2: ROSA (DESTAQUE AMIGO HAVAIANA!) */}
              <article className="lp-cover is-pink is-featured">
                <div className="lp-cover-top">
                  <span>PAPELZIN COMICS</span>
                  <span>{pt ? 'FAVORITO' : 'POPULAR'}</span>
                </div>
                <div className="lp-cover-hero">
                  <div className="lp-cover-meta-row">
                    <span className="lp-cover-mini-pill">
                      {pt ? 'EDIÇÃO ESPECIAL' : 'SPECIAL ISSUE'}
                    </span>
                    <span className="lp-cover-badge">17/18–45/46</span>
                  </div>
                  <h3 className="lp-cover-title">HAVAIANA</h3>
                </div>
                <div className="lp-cover-body">
                  <div className="lp-cover-box">
                    {pt ? 'NUMERAÇÃO OBRIGATÓRIA' : 'SHOE SIZE BUILT IN'}
                  </div>
                  <ul className="lp-cover-list">
                    <li>
                      {pt
                        ? 'Numeração Baby (17/18), Kids e Adulto (45/46)'
                        : 'Baby (17/18), Kids & Adult (45/46) sizes'}
                    </li>
                    <li>
                      {pt
                        ? 'Modelo: Slim, Top, Slide, Tradicional'
                        : 'Model: Slim, Top, Slide, Classic'}
                    </li>
                    <li>{pt ? 'Cores favoritas e cores a evitar' : 'Favorite & avoid colors'}</li>
                  </ul>
                  <Link to="/register" className="button primary">
                    {pt ? 'Criar Amigo Havaiana' : 'Start Amigo Havaiana'}
                  </Link>
                </div>
              </article>

              {/* CAPA 3: CIANO */}
              <article className="lp-cover is-cyan">
                <div className="lp-cover-top">
                  <span>PAPELZIN COMICS</span>
                  <span>{pt ? 'EDIÇÃO #03' : 'ISSUE #03'}</span>
                </div>
                <div className="lp-cover-hero">
                  <div className="lp-cover-meta-row">
                    <span className="lp-cover-mini-pill">{pt ? 'DO SEU JEITO' : 'YOUR WAY'}</span>
                    <span className="lp-cover-badge">{pt ? 'LIVRE' : 'CUSTOM'}</span>
                  </div>
                  <h3 className="lp-cover-title">{pt ? 'CHOCO & +' : 'CUSTOM'}</h3>
                </div>
                <div className="lp-cover-body">
                  <div className="lp-cover-box">
                    {pt ? 'CHOCOLATE, CANECA, LIVRO' : 'CHOCOLATE, MUG, BOOK'}
                  </div>
                  <ul className="lp-cover-list">
                    <li>{pt ? 'Escolha cada campo da ficha' : 'Toggle any gift field'}</li>
                    <li>{pt ? 'Marque o que é obrigatório' : 'Set required fields'}</li>
                    <li>
                      {pt ? 'Ideal para firma, amigos e família' : 'Great for office & family'}
                    </li>
                  </ul>
                  <Link to="/register" className="button ss-cyan-btn">
                    {pt ? 'Personalizar tema' : 'Customize theme'}
                  </Link>
                </div>
              </article>
            </div>

            {/* FAIXA AMARELA HALFTONE (CHIPS DE NUMERAÇÃO) */}
            <div className="lp-yellow-strip">
              <div className="lp-yellow-strip-head">
                <div>
                  <span className="lp-kicker">● {pt ? 'AMIGO HAVAIANA' : 'AMIGO HAVAIANA'}</span>
                  <h3>
                    {pt
                      ? 'DO 17/18 BABY AO 45/46 ADULTO. NINGUÉM ERRA O NÚMERO.'
                      : 'FROM 17/18 BABY TO 45/46 ADULT. ZERO WRONG SIZES.'}
                  </h3>
                </div>
                <p>
                  {pt
                    ? 'Cada participante toca no número e no modelo preferido direto pelo celular — o organizador até vê se falta alguém preencher antes de sortear.'
                    : 'Every participant taps their size and preferred model on mobile — and the organizer gets a warning if anyone is still missing before the draw.'}
                </p>
              </div>
              <div className="lp-bubbles">
                {HAVAIANAS_CHIPS.map((chip) => (
                  <span key={chip} className="lp-bubble">
                    <span className="lp-bubble-dot" aria-hidden="true" />
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SEÇÃO 3: AO VIVO (2 PAINÉIS LADO A LADO) */}
        <section id="ao-vivo" className="lp-section">
          <div className="lp-wrap">
            <span className="lp-kicker">● {pt ? 'TUDO SOB CONTROLE' : 'LIVE OVERVIEW'}</span>
            <h2 className="lp-h2">
              {pt ? (
                <>
                  TUDO ORGANIZADO, <span className="lp-sticker is-cyan">AO VIVO</span>
                </>
              ) : (
                <>
                  EVERY SLIP, <span className="lp-sticker is-cyan">DRAWN LIVE</span>
                </>
              )}
            </h2>
            <p className="lp-section-sub">
              {pt
                ? 'Acompanhe quem confirmou o "Sou eu!", quem já colocou o número da Havaiana e troque perguntas anônimas sem sair do grupo.'
                : 'Track who confirmed “That’s me!”, who filled in their shoe size, and exchange anonymous questions right inside the group.'}
            </p>

            <div className="lp-live-grid">
              <div className="lp-live-card">
                <div className="lp-live-head">
                  <strong>● {pt ? 'LISTA DO GRUPO' : 'GROUP ROSTER'}</strong>
                  <Badge tone="accent">{pt ? 'AO VIVO' : 'LIVE'}</Badge>
                </div>
                <ul className="lp-live-list">
                  <li>
                    <span>
                      <strong>Tio Carlos</strong> · {pt ? 'Sem cadastro + PIN' : 'Guest + PIN'}
                    </span>
                    <Badge tone="success">41/42 · ✔</Badge>
                  </li>
                  <li>
                    <span>
                      <strong>Ana Clara</strong> · {pt ? 'Com conta' : 'Account'}
                    </span>
                    <Badge tone="success">37/38 · ✔</Badge>
                  </li>
                  <li>
                    <span>
                      <strong>João Pedro</strong> ·{' '}
                      {pt ? 'Clicou "Sou eu!"' : 'Tapped “That’s me!”'}
                    </span>
                    <Badge tone="warning">{pt ? 'Aprovar' : 'Approve'}</Badge>
                  </li>
                  <li>
                    <span>
                      <strong>Prima Bia</strong> · {pt ? 'Já comprou o presente' : 'Gift bought'}
                    </span>
                    <Badge tone="accent">{pt ? 'Já revelou' : 'Revealed'}</Badge>
                  </li>
                </ul>
              </div>

              <div className="lp-live-card">
                <div className="lp-live-head">
                  <strong>● {pt ? 'PERGUNTAS ANÔNIMAS' : 'ANONYMOUS Q&A'}</strong>
                  <Badge>{pt ? 'SECRETO' : 'SECRET'}</Badge>
                </div>
                <div className="lp-qa-preview">
                  <div className="lp-qa-preview-item">
                    <strong>
                      {pt
                        ? '“Você prefere Havaiana lisa ou com estampa?”'
                        : '“Do you prefer plain or patterned Havaianas?”'}
                    </strong>
                    <span className="muted">
                      →{' '}
                      {pt
                        ? '“Prefiro lisa! Azul marinho ou preta não tem erro.”'
                        : '“Plain! Navy blue or black never fails.”'}
                    </span>
                  </div>
                  <div className="lp-qa-preview-item">
                    <strong>
                      {pt
                        ? '“Usa correia fina (Slim) ou tradicional?”'
                        : '“Do you prefer Slim or Traditional straps?”'}
                    </strong>
                    <span className="muted">
                      → {pt ? '“Slim! 37/38 certinho.”' : '“Slim! Size 37/38 fits great.”'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SEÇÃO 4: TRÊS PAINÉIS ATÉ SEU PRIMEIRO SORTEIO */}
        <section id="passos" className="lp-section">
          <div className="lp-wrap">
            <span className="lp-kicker">● {pt ? 'PASSO A PASSO' : 'THE STORY SO FAR'}</span>
            <h2 className="lp-h2">
              {pt ? (
                <>
                  TRÊS PAINÉIS ATÉ <span className="lp-sticker is-yellow">SEU SORTEIO</span>
                </>
              ) : (
                <>
                  THREE PANELS TO <span className="lp-sticker is-yellow">YOUR FIRST DRAW</span>
                </>
              )}
            </h2>

            <div className="lp-steps">
              <article className="lp-step">
                <span className="lp-step-num">1</span>
                <h3>{pt ? 'CRIE E COLOQUE OS NOMES' : 'CREATE & ADD NAMES'}</h3>
                <p>
                  {pt
                    ? 'Escolha o tema Amigo Havaiana (ou outro), cole os nomes manuais e defina restrições de casais se precisar.'
                    : 'Pick Amigo Havaiana (or any theme), paste manual names, and add couple exclusions if needed.'}
                </p>
              </article>

              <article className="lp-step">
                <span className="lp-step-num">2</span>
                <h3>{pt ? 'COMPARTILHE NO WHATSAPP' : 'SHARE ON WHATSAPP'}</h3>
                <p>
                  {pt
                    ? 'Mande o link geral ("Sou eu!") ou o link pessoal de cada participante — funciona com conta ou sem cadastro.'
                    : 'Share the group link (“That’s me!”) or each person’s personal link — works with or without an account.'}
                </p>
              </article>

              <article className="lp-step">
                <span className="lp-step-num">3</span>
                <h3>{pt ? 'SORTEIE E REVELE!' : 'DRAW & REVEAL!'}</h3>
                <p>
                  {pt
                    ? 'Dispare o sorteio com 1 clique. Cada pessoa abre seu papelzin, vê a numeração da Havaiana e manda perguntas anônimas.'
                    : 'Run the draw in 1 click. Everyone opens their slip, sees their match’s shoe size, and asks anonymous questions.'}
                </p>
              </article>
            </div>

            {/* CTA FINAL COM E-MAIL */}
            <div className="lp-final-cta">
              <h2>{pt ? 'BORA ORGANIZAR SEU AMIGO HAVAIANA?' : 'READY FOR YOUR NEXT DRAW?'}</h2>
              <p>
                {pt
                  ? 'Crie sua conta grátis em segundos e já monte seu primeiro grupo do Papelzin.'
                  : 'Create your free account in seconds and launch your first Papelzin group.'}
              </p>
              <form className="lp-final-form" onSubmit={startWithEmail}>
                <input
                  type="email"
                  aria-label={pt ? 'seu e-mail' : 'your email'}
                  placeholder={pt ? 'seu@email.com' : 'you@example.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit">{pt ? 'Começar agora' : 'Start now'}</button>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <span className="lp-brand" style={{ fontSize: 15 }}>
            <ProductMark size={20} />
            {APP_NAME}
          </span>
          <div className="lp-footer-links">
            <Link to="/privacy">{pt ? 'Privacidade' : 'Privacy'}</Link>
            <Link to="/terms">{pt ? 'Termos' : 'Terms'}</Link>
            <Link to="/login">{pt ? 'Entrar' : 'Sign in'}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
