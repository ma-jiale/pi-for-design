type HeroAccent = "apricot" | "sage" | "plum";
type ProductTone = "sunrise" | "forest" | "cocoa";

interface HeroVisualProps {
  accent: HeroAccent;
  "data-uidr": string;
}

interface ProductCardProps {
  nodeId: string;
  number: string;
  name: string;
  origin: string;
  notes: string;
  price: string;
  tone: ProductTone;
  badge?: string;
}

interface OriginCardProps {
  nodeId: string;
  region: string;
  country: string;
  altitude: string;
  process: string;
  index: string;
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 10h11M11 5l5 5-5 5" />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.5 8.5h9l1 11h-11l1-11Z" />
      <path d="M9.5 9V7a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m8 1.3 1.7 4.4 4.7.2-3.7 3 1.3 4.6-4-2.6-4 2.6 1.3-4.6-3.7-3 4.7-.2L8 1.3Z" />
    </svg>
  );
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 34 34" aria-hidden="true">
      <circle cx="17" cy="17" r="15.5" />
      <path d="M17 7.5c4.7 2.8 6.7 6 6.1 9.5-.7 4.3-4.6 7.7-10.8 9.5 1.1-3.6.6-6.8-1.4-9.7C8.7 13.7 10.7 10.6 17 7.5Z" />
      <path d="M17.4 9.4c-.4 4.6-2.1 9.6-5.1 15" />
    </svg>
  );
}

function HeroVisual({ accent, "data-uidr": nodeId }: HeroVisualProps) {
  return (
    <figure
      className={`hero-visual hero-visual--${accent}`}
      data-uidr={nodeId}
      aria-label="A bag of Morrow Daybreak coffee beside a freshly poured cup"
    >
      <div className="hero-visual__halo" aria-hidden="true" />
      <div className="hero-visual__index" data-uidr="node_hero_visual_index">
        <span>01</span>
        <span>Seasonal roast</span>
      </div>
      <svg className="hero-visual__botanical" viewBox="0 0 280 360" aria-hidden="true">
        <path d="M32 336C69 249 98 168 144 32" />
        <path d="M101 164c-42 0-59-27-58-58 35 2 58 18 58 58Z" />
        <path d="M125 105c-4-39 20-61 53-65-1 35-17 60-53 65Z" />
        <path d="M74 239c-43 2-63-23-65-54 35-1 61 13 65 54Z" />
        <path d="M96 219c36-23 68-14 86 12-30 20-58 20-86-12Z" />
        <circle cx="110" cy="143" r="12" />
        <circle cx="124" cy="156" r="11" />
        <circle cx="135" cy="139" r="10" />
      </svg>
      <div className="hero-visual__surface" aria-hidden="true" />
      <div className="hero-cup" data-uidr="node_hero_cup" aria-hidden="true">
        <div className="hero-cup__coffee" />
        <div className="hero-cup__handle" />
        <div className="hero-cup__shadow" />
      </div>
      <div className="coffee-pack" data-uidr="node_hero_pack">
        <div className="coffee-pack__fold" />
        <div className="coffee-pack__label">
          <BrandMark />
          <span className="coffee-pack__brand">MORROW</span>
          <span className="coffee-pack__rule" />
          <strong>DAYBREAK</strong>
          <small>Ethiopia · Natural</small>
          <span className="coffee-pack__weight">250 g</span>
        </div>
      </div>
      <figcaption className="hero-note" data-uidr="node_hero_note">
        <span className="hero-note__line" aria-hidden="true" />
        <span>
          <strong>Roasted 18 Jul</strong>
          Rest for 7 days, then brew bright.
        </span>
      </figcaption>
      <div className="hero-stamp" data-uidr="node_hero_stamp" aria-label="Packed by hand">
        <span>PACKED BY HAND · MORROW ·</span>
        <strong>M</strong>
      </div>
    </figure>
  );
}

function ProductCard({
  nodeId,
  number,
  name,
  origin,
  notes,
  price,
  tone,
  badge,
}: ProductCardProps) {
  return (
    <article className={`product-card product-card--${tone}`} data-uidr={nodeId}>
      <div className="product-card__art" data-uidr={`${nodeId}_art`}>
        <span className="product-card__number">{number}</span>
        {badge ? <span className="product-card__badge">{badge}</span> : null}
        <svg className="product-card__branch" viewBox="0 0 240 250" aria-hidden="true">
          <path d="M36 235C89 177 126 107 163 15" />
          <path d="M105 138c-36-3-50-27-45-52 29 4 48 20 45 52Z" />
          <path d="M131 83c1-31 21-47 47-47-2 28-16 46-47 47Z" />
          <path d="M73 188c-34 2-51-18-51-43 28-1 48 11 51 43Z" />
          <circle cx="117" cy="119" r="9" />
          <circle cx="127" cy="131" r="8" />
        </svg>
        <div className="mini-pack" aria-hidden="true">
          <BrandMark />
          <span>MORROW</span>
          <strong>{name}</strong>
          <small>Whole bean</small>
        </div>
      </div>
      <div className="product-card__content" data-uidr={`${nodeId}_content`}>
        <div className="product-card__meta">
          <span>{origin}</span>
          <span>{price}</span>
        </div>
        <h3 data-uidr={`${nodeId}_title`}>{name}</h3>
        <p data-uidr={`${nodeId}_notes`}>{notes}</p>
        <a className="text-link" href="#newsletter" data-uidr={`${nodeId}_link`}>
          Add to bag <ArrowIcon />
        </a>
      </div>
    </article>
  );
}

function OriginCard({ nodeId, region, country, altitude, process, index }: OriginCardProps) {
  return (
    <article className="origin-card" data-uidr={nodeId}>
      <div className="origin-card__index">{index}</div>
      <div>
        <span className="eyebrow">{country}</span>
        <h3 data-uidr={`${nodeId}_title`}>{region}</h3>
      </div>
      <dl>
        <div>
          <dt>Altitude</dt>
          <dd>{altitude}</dd>
        </div>
        <div>
          <dt>Process</dt>
          <dd>{process}</dd>
        </div>
      </dl>
    </article>
  );
}

export function GeneratedPage() {
  return (
    <main className="site-page" data-uidr="node_page">
      <aside className="announcement" data-uidr="node_announcement">
        <p>Free express shipping on subscriptions</p>
        <p className="announcement__edition">Edition No. 07 · Winter 2026</p>
        <a href="#collection">Taste the new harvest</a>
      </aside>

      <header className="site-header" data-uidr="node_nav">
        <a className="brand" href="#top" data-uidr="node_brand" aria-label="Morrow Coffee home">
          <BrandMark />
          <span>MORROW</span>
        </a>
        <nav className="desktop-nav" data-uidr="node_nav_links" aria-label="Main navigation">
          <a href="#collection" data-uidr="node_nav_shop">Shop coffee</a>
          <a href="#ritual" data-uidr="node_nav_ritual">Our ritual</a>
          <a href="#origins" data-uidr="node_nav_origins">Origins</a>
          <a href="#journal" data-uidr="node_nav_journal">Journal</a>
        </nav>
        <div className="header-actions" data-uidr="node_nav_actions">
          <span className="roast-status" data-uidr="node_roast_status">
            <i /> Roasting today
          </span>
          <button className="bag-button" type="button" data-uidr="node_bag_button" aria-label="Open bag">
            <BagIcon />
            <span>Bag</span>
            <b>2</b>
          </button>
          <button className="menu-button" type="button" data-uidr="node_menu_button" aria-label="Open menu">
            <span />
            <span />
          </button>
        </div>
      </header>

      <section className="hero-shell" id="top" data-uidr="node_hero">
        <div className="hero-copy" data-uidr="node_hero_copy">
          <p className="eyebrow hero-eyebrow" data-uidr="node_hero_eyebrow">
            Small-batch coffee · Naarm / Melbourne
          </p>
          <h1 className="hero-title" data-uidr="node_hero_title">Coffee for slower mornings.</h1>
          <p className="hero-body" data-uidr="node_hero_body">
            Thoughtfully sourced, lightly roasted, and delivered while it is still singing. Coffee with
            a bright point of view and nothing to hide.
          </p>
          <div className="hero-actions" data-uidr="node_hero_actions">
            <a className="button button--dark" href="#collection" data-uidr="node_primary_cta">
              Find your coffee <ArrowIcon />
            </a>
            <a className="button button--quiet" href="#ritual" data-uidr="node_secondary_cta">
              Meet the roastery
            </a>
          </div>
          <div className="hero-proof" data-uidr="node_hero_proof">
            <div className="proof-avatars" aria-hidden="true">
              <span>LM</span>
              <span>AO</span>
              <span>JS</span>
            </div>
            <div>
              <span className="proof-stars"><StarIcon /><StarIcon /><StarIcon /><StarIcon /><StarIcon /></span>
              <p><strong>4.9</strong> from 2,100 morning people</p>
            </div>
          </div>
        </div>
        <HeroVisual data-uidr="node_hero_visual" accent="apricot" />
      </section>

      <div className="ticker" data-uidr="node_ticker" aria-label="Coffee promises">
        <div>
          <span>Roasted every Tuesday</span><i>✦</i>
          <span>Traceable lots only</span><i>✦</i>
          <span>Compostable mailers</span><i>✦</i>
          <span>Free brew guidance</span><i>✦</i>
          <span aria-hidden="true">Roasted every Tuesday</span><i aria-hidden="true">✦</i>
          <span aria-hidden="true">Traceable lots only</span>
        </div>
      </div>

      <section className="collection section-shell" id="collection" data-uidr="node_collection">
        <div className="section-heading" data-uidr="node_collection_heading">
          <div>
            <p className="eyebrow">Fresh on the shelf</p>
            <h2 data-uidr="node_collection_title">Choose your morning mood.</h2>
          </div>
          <p data-uidr="node_collection_body">
            Three expressive coffees, each roasted to make sweetness the loudest thing in your cup.
          </p>
        </div>
        <div className="product-grid" data-uidr="node_product_grid">
          <ProductCard
            nodeId="node_product_daybreak"
            number="01"
            name="Daybreak"
            origin="Guji, Ethiopia"
            notes="Nectarine · Jasmine · Honey"
            price="$24"
            tone="sunrise"
            badge="Bestseller"
          />
          <ProductCard
            nodeId="node_product_fieldnote"
            number="02"
            name="Field Note"
            origin="Huila, Colombia"
            notes="Red apple · Caramel · Cacao"
            price="$22"
            tone="forest"
          />
          <ProductCard
            nodeId="node_product_afterglow"
            number="03"
            name="Afterglow"
            origin="Mantiqueira, Brazil"
            notes="Praline · Plum · Soft spice"
            price="$21"
            tone="cocoa"
          />
        </div>
      </section>

      <section className="ritual" id="ritual" data-uidr="node_ritual">
        <div className="ritual-visual" data-uidr="node_ritual_visual">
          <svg viewBox="0 0 720 760" role="img" aria-label="A hand pouring coffee through a ceramic dripper">
            <rect width="720" height="760" fill="#d7a66c" />
            <circle cx="594" cy="126" r="154" fill="#eacb99" />
            <path d="M-22 650c188-104 399-137 759-80v210H-22Z" fill="#9d4938" />
            <path d="M237 312h259l-42 169H280l-43-169Z" fill="#f3eddf" />
            <path d="M280 481h174l42 28H237l43-28Z" fill="#241b17" opacity=".18" />
            <path d="M296 312c19-47 61-76 93-76s75 29 91 76H296Z" fill="#2b201b" />
            <path d="M190 132c69-37 177-30 225 29l-62 71c-45-38-101-45-159-26l-4-74Z" fill="#f0be91" />
            <path d="M50 88c101-60 192-55 268 4l-84 99c-48-30-103-34-165-11L50 88Z" fill="#263e37" />
            <path d="M472 77c73 31 121 79 145 146l-73 28c-13-50-44-84-93-104l21-70Z" fill="#f0be91" />
            <path d="M478 65c56 19 105 53 149 101l-60 66c-29-42-68-71-115-86l26-81Z" fill="#263e37" />
            <path d="M432 132c6 71-5 124-34 158" fill="none" stroke="#f7efe1" strokeWidth="8" strokeLinecap="round" />
            <path d="M419 131c12-10 25-9 34 3" fill="none" stroke="#241b17" strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="367" cy="594" rx="155" ry="36" fill="#241b17" opacity=".16" />
            <rect x="300" y="501" width="136" height="104" rx="12" fill="#f3eddf" />
            <path d="M434 526h30c47 0 48 62 3 69h-31" fill="none" stroke="#f3eddf" strokeWidth="22" />
            <path d="M324 523c20 14 69 15 91 0" fill="none" stroke="#5b3027" strokeWidth="7" strokeLinecap="round" />
          </svg>
          <div className="ritual-visual__caption">
            <span>Our daily pour-over</span>
            <span>02:45 min · 94°C</span>
          </div>
        </div>
        <div className="ritual-copy" data-uidr="node_ritual_copy">
          <p className="eyebrow eyebrow--light">A small daily ritual</p>
          <h2 data-uidr="node_ritual_title">Good coffee asks for attention, not expertise.</h2>
          <p className="ritual-intro" data-uidr="node_ritual_body">
            We roast for ease: forgiving recipes, generous sweetness, and a cup that tastes beautiful
            even before you are fully awake.
          </p>
          <ol className="ritual-steps" data-uidr="node_ritual_steps">
            <li data-uidr="node_ritual_step_one">
              <span>01</span>
              <div><h3>Grind fresh</h3><p>Medium-fine, like soft beach sand.</p></div>
            </li>
            <li data-uidr="node_ritual_step_two">
              <span>02</span>
              <div><h3>Pour slowly</h3><p>60g at a time, letting the bed settle.</p></div>
            </li>
            <li data-uidr="node_ritual_step_three">
              <span>03</span>
              <div><h3>Stay awhile</h3><p>Drink warm, preferably without a screen.</p></div>
            </li>
          </ol>
          <a className="button button--cream" href="#journal" data-uidr="node_brew_guide_cta">
            Read the brew guide <ArrowIcon />
          </a>
        </div>
      </section>

      <section className="origins section-shell" id="origins" data-uidr="node_origins">
        <div className="origins-intro" data-uidr="node_origins_intro">
          <div>
            <p className="eyebrow">Coffee with coordinates</p>
            <h2 data-uidr="node_origins_title">Know exactly where your morning began.</h2>
          </div>
          <div>
            <p data-uidr="node_origins_body">
              Every Morrow lot names its producer, farm, harvest, and price paid. Traceability is not a
              sticker for us; it is the start of better coffee.
            </p>
            <a className="text-link" href="#journal" data-uidr="node_origins_link">
              Our sourcing standard <ArrowIcon />
            </a>
          </div>
        </div>
        <div className="origin-layout" data-uidr="node_origin_layout">
          <div className="origin-map" data-uidr="node_origin_map">
            <div className="origin-map__coordinates">06° 10′ N<br />75° 35′ W</div>
            <svg viewBox="0 0 740 520" aria-hidden="true">
              <path d="M100 96c80-43 150-40 211-4 71 41 124 30 207 5 70-21 118 8 120 71 2 68-45 101-86 142-55 56-57 129-136 146-81 17-121-51-181-75-57-23-140 2-169-58-30-62 29-105 19-158-5-29-20-49 15-69Z" />
              <path d="M111 184c110 12 188 69 262 145 61 62 124 70 220 42" />
              <path d="M173 107c57 80 93 174 89 283M516 105c-58 90-91 184-83 291" />
            </svg>
            <div className="map-pin map-pin--one"><i /><span>Guji</span></div>
            <div className="map-pin map-pin--two"><i /><span>Huila</span></div>
            <div className="map-pin map-pin--three"><i /><span>Minas Gerais</span></div>
          </div>
          <div className="origin-list" data-uidr="node_origin_list">
            <OriginCard nodeId="node_origin_guji" region="Guji" country="Ethiopia" altitude="2,100 masl" process="Natural" index="01" />
            <OriginCard nodeId="node_origin_huila" region="Huila" country="Colombia" altitude="1,850 masl" process="Washed" index="02" />
            <OriginCard nodeId="node_origin_mantiqueira" region="Mantiqueira" country="Brazil" altitude="1,300 masl" process="Pulped natural" index="03" />
          </div>
        </div>
      </section>

      <section className="journal section-shell" id="journal" data-uidr="node_journal">
        <div className="section-heading section-heading--journal" data-uidr="node_journal_heading">
          <div><p className="eyebrow">From the journal</p><h2 data-uidr="node_journal_title">Notes worth lingering over.</h2></div>
          <a className="text-link" href="#footer" data-uidr="node_journal_all">View all stories <ArrowIcon /></a>
        </div>
        <div className="journal-grid" data-uidr="node_journal_grid">
          <article className="journal-card journal-card--feature" data-uidr="node_journal_feature">
            <div className="journal-card__image journal-card__image--field" aria-hidden="true">
              <span className="sun" /><span className="hill hill--one" /><span className="hill hill--two" />
              <span className="field-lines" />
            </div>
            <div className="journal-card__copy">
              <p className="eyebrow">Field notes · 6 min</p>
              <h3 data-uidr="node_journal_feature_title">What “in season” means for a cup of coffee</h3>
              <p>Following one harvest from ripe cherry to the first crack in our roaster.</p>
              <a className="text-link" href="#footer">Read story <ArrowIcon /></a>
            </div>
          </article>
          <article className="journal-card" data-uidr="node_journal_secondary">
            <div className="journal-card__image journal-card__image--table" aria-hidden="true">
              <span className="table-cup" /><span className="table-book" /><span className="table-shadow" />
            </div>
            <div className="journal-card__copy">
              <p className="eyebrow">At home · 4 min</p>
              <h3 data-uidr="node_journal_secondary_title">The unhurried guide to better weekday coffee</h3>
              <a className="text-link" href="#footer">Read story <ArrowIcon /></a>
            </div>
          </article>
        </div>
      </section>

      <section className="newsletter" id="newsletter" data-uidr="node_newsletter">
        <div className="newsletter-mark" aria-hidden="true"><BrandMark /></div>
        <div className="newsletter-copy" data-uidr="node_newsletter_copy">
          <p className="eyebrow">The Morrow letter</p>
          <h2 data-uidr="node_newsletter_title">A better morning, now and then.</h2>
          <p data-uidr="node_newsletter_body">New coffees, thoughtful recipes, and field notes. Sent twice a month, never before sunrise.</p>
        </div>
        <form className="newsletter-form" data-uidr="node_newsletter_form">
          <label htmlFor="morrow-email">Email address</label>
          <div>
            <input id="morrow-email" type="email" placeholder="you@example.com" />
            <button type="submit" data-uidr="node_newsletter_submit" aria-label="Join the Morrow letter"><ArrowIcon /></button>
          </div>
          <small>By subscribing, you agree to our terms. Unsubscribe anytime.</small>
        </form>
      </section>

      <footer className="site-footer" id="footer" data-uidr="node_footer">
        <div className="footer-brand" data-uidr="node_footer_brand">
          <a className="brand brand--footer" href="#top"><BrandMark /><span>MORROW</span></a>
          <p>Roasting expressive coffees for slower, brighter mornings.</p>
          <span>Naarm / Melbourne · Australia</span>
        </div>
        <div className="footer-links" data-uidr="node_footer_links">
          <div><h3>Shop</h3><a href="#collection">All coffee</a><a href="#collection">Subscriptions</a><a href="#collection">Equipment</a><a href="#collection">Gift cards</a></div>
          <div><h3>Learn</h3><a href="#ritual">Brew guides</a><a href="#origins">Sourcing</a><a href="#journal">Journal</a><a href="#footer">FAQ</a></div>
          <div><h3>Visit</h3><a href="#footer">Our roastery</a><a href="#footer">Stockists</a><a href="#footer">Wholesale</a><a href="#footer">Contact</a></div>
        </div>
        <div className="footer-bottom" data-uidr="node_footer_bottom">
          <span>© 2026 Morrow Coffee Roasters</span>
          <div><a href="#footer">Instagram</a><a href="#footer">Privacy</a><a href="#footer">Terms</a></div>
          <span>Make room for morning.</span>
        </div>
      </footer>
    </main>
  );
}
