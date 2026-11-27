const CONTACT = {
  place: 'LSB Cafeteria',
  campus: 'Don Salvador Campus, De La Salle Araneta University',
  city: 'Malabon City',
  phone: '0912 345 6789',
  phoneTel: '+639123456789',
  fbText: 'facebook.com/vmes.dlsau',
  fbUrl: 'https://facebook.com/vmes.dlsau',
}

const MANAGERS = [
  { name: 'Ms. Veenus Delos Reyes', role: 'Owner', photo: '/Veenus.png' },
  { name: 'Marilyn Dioneda Doroja', role: 'Manager', photo: '/Doroja.jpg' },
]

function Icon({ children }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const STEPS = [
  ['Choose a stall', 'Pick Vmes Canteen, Siomai House, Potato Corner or Tender Juicy.', <path key="a" d="M4 6h16M4 12h16M4 18h10" />],
  ['Add to cart', 'Tap the green + button on each item you want.', <g key="b"><path d="M6 7h12l-1 13H7L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" /></g>],
  ['Select a delivery time', 'Pick an available time slot that fits your class schedule.', <g key="c"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></g>],
  ['Confirm your order', 'Review your items and delivery time, then confirm. A QR code is issued.', <g key="d"><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></g>],
  ['Receive your order', 'Present your QR code to receive your order at your chosen time.', <g key="e"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v3M17 20h4" /></g>],
]

export default function StaticSections() {
  return (
    <>
      <section className="d-how">
        <h2>How to order</h2>
        <p className="sub">Reserve your meal in five steps.</p>
        <ol className="how-steps">
          {STEPS.map(([title, desc, icon], i) => (
            <li key={title}>
              <span className="how-ic"><Icon>{icon}</Icon></span>
              <span className="how-n">0{i + 1}</span>
              <strong>{title}</strong>
              <p>{desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="d-sec" id="about">
        <div className="about">
          <div className="about-main">
            <span className="eyebrow">About VMES</span>
            <h2>Convenient campus dining for the DLSAU community</h2>
            <p>VMES is the official canteen reservation system of De La Salle Araneta University. It enables students, faculty and staff to view the menus of Vmes Canteen, Siomai House, Potato Corner and Tender Juicy, reserve their orders in advance, and receive them at a chosen time, verified by a personal QR code.</p>
            <p>Our commitment is simple: less waiting in line, more time for learning, and a well-prepared meal for every member of the community.</p>
          </div>
          <ul className="about-facts">
            <li><strong>4</strong><span>Partner stalls</span></li>
            <li><strong>QR</strong><span>Verified orders</span></li>
            <li><strong>5</strong><span>Simple steps to order</span></li>
          </ul>
        </div>

        <div className="card mgr-card">
          <span className="eyebrow dark">Leadership</span>
          <h3>Meet the owner and manager</h3>
          <p className="mgr-sub">The people behind every meal served at VMES.</p>
          <div className="mgrs two">
            {MANAGERS.map((m) => (
              <div className="mgr" key={m.name}>
                <img src={m.photo} alt={m.name} />
                <strong>{m.name}</strong>
                <p>{m.role}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="d-sec" id="contact">
        <div className="card ct-card">
          <span className="eyebrow dark">Contact and location</span>
          <h3>Find us on campus</h3>
          <p className="ct-sub">Visit the stalls or reach out if you have questions about your order.</p>
          <div className="ct-grid">
            <div className="ct-item">
              <span className="how-ic"><Icon><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></Icon></span>
              <div>
                <strong>Location</strong>
                <p>{CONTACT.place}<br />{CONTACT.campus}<br />{CONTACT.city}</p>
              </div>
            </div>
            <div className="ct-item">
              <span className="how-ic"><Icon><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></Icon></span>
              <div>
                <strong>Phone</strong>
                <p><a href={`tel:${CONTACT.phoneTel}`}>{CONTACT.phone}</a></p>
              </div>
            </div>
            <div className="ct-item">
              <span className="how-ic"><Icon><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" /></Icon></span>
              <div>
                <strong>Facebook</strong>
                <p><a href={CONTACT.fbUrl} target="_blank" rel="noopener noreferrer">{CONTACT.fbText}</a></p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export function Footer() {
  return (
    <footer className="d-foot">
      <div className="d-wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <img src="/logo.png" alt="" />
            <div>
              <strong>VMES</strong>
              <p>Canteen Reservation System of De La Salle Araneta University</p>
            </div>
          </div>
          <div>
            <h4>Location</h4>
            <p>{CONTACT.place}, {CONTACT.campus}, {CONTACT.city}</p>
          </div>
          <div>
            <h4>Contact</h4>
            <p><a href={`tel:${CONTACT.phoneTel}`}>{CONTACT.phone}</a></p>
            <p><a href={CONTACT.fbUrl} target="_blank" rel="noopener noreferrer">{CONTACT.fbText}</a></p>
          </div>
        </div>
        <div className="foot-bar">
          <span>© {new Date().getFullYear()} VMES – De La Salle Araneta University</span>
          <span>For God and Country</span>
        </div>
      </div>
    </footer>
  )
}