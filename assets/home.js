/* =============================================================
   LEAD CAPTURE — Google Sheets
   -------------------------------------------------------------
   Both the contact form and the Digi chatbot post the SAME payload
   shape to ONE Apps Script Web App, which appends a row to:

     Tab:   Leads

   Column order (must match apps-script/Code.gs):
     A Timestamp | B Source | C Name | D Email | E Phone
     F Company   | G Message | H Page | I Referrer

   SETUP: deploy apps-script/Code.gs as a Web App
   (Execute as: Me · Who has access: Anyone) and paste the /exec
   URL below. Everything else is already wired.
   ============================================================= */
const LEAD_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyUP784zh1p-F8PgsunZvzGX5hiLTyJlHflbDfrOREp586GtLTkpU1sAFIT030yrrjQ/exec';

function buildLead(fields, source) {
    return {
        timestamp: new Date().toISOString(),
        source: source,
        name: fields.name || '',
        email: fields.email || '',
        phone: fields.phone || '',
        company: fields.company || '',
        message: fields.message || '',
        page: location.pathname + location.search,
        referrer: document.referrer || 'direct'
    };
}

// Only reports success when the lead script says the row was saved.
// No custom headers: that keeps this a "simple" request, which Apps
// Script can answer across origins.
async function postLead(payload) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 25000);
    try {
        const response = await fetch(LEAD_ENDPOINT, {
            method: 'POST',
            body: JSON.stringify(payload),
            signal: abort.signal
        });
        const result = await response.json();
        const saved = result.ok === true || result.result === 'success';
        if (!response.ok || !saved) throw new Error(result.error || 'Lead was not saved');
        return { success: true };
    } catch (error) {
        console.error('Lead submit failed:', error);
        return { success: false, error: error.message };
    } finally {
        clearTimeout(timer);
    }
}

async function sendToGoogleSheets(formData) {
    return postLead(buildLead({
        name: formData.get('name'),
        email: formData.get('email'),
        company: formData.get('company'),
        phone: formData.get('phone'),
        // The sheet has no service column, so it leads the message
        message: 'Service: ' + formData.get('service') + '\n' + formData.get('message')
    }, 'Contact form'));
}

document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const href = this.getAttribute('href');
        if (href === '#' || href.length < 2) return;
        e.preventDefault();
        const target = document.querySelector(href);
        if (target) {
            const navHeight = document.querySelector('.nav').offsetHeight + 20;
            const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - navHeight;
            window.scrollTo({
                top: targetPosition,
                behavior: 'smooth'
            });
        }
    });
});

const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
        }
    });
}, observerOptions);

document.querySelectorAll('.fade-in').forEach(el => {
    observer.observe(el);
});

(function initContactForm() {
    const form = document.querySelector('.contact-form');
    const status = document.getElementById('formStatus');
    const button = form.querySelector('.submit-btn');
    const { email, phone, service } = form.elements;

    // Links such as /?service=website#contact arrive with the service chosen
    const key = new URLSearchParams(location.search).get('service');
    const wanted = [...service.options].find(o => o.dataset.key === key);
    if (key && wanted) wanted.selected = true;

    const checkContact = () => {
        const digits = phone.value.replace(/\D/g, '').length;
        const badPhone = phone.value.trim() && (digits < 10 || digits > 15 || /[a-z]/i.test(phone.value));
        phone.setCustomValidity(
            badPhone ? 'Please check the phone number. It should have at least 10 digits.'
            : !phone.value.trim() && !email.value.trim() ? 'Add a phone number or an email so we can reply.' : '');
    };
    phone.addEventListener('input', checkContact);
    email.addEventListener('input', checkContact);
    checkContact();

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (button.disabled) return;
        const label = button.textContent;
        const data = new FormData(form);
        button.disabled = true;
        button.textContent = 'Sending...';
        status.hidden = true;

        const result = await sendToGoogleSheets(data);
        if (result.success) {
            const done = document.createElement('div');
            done.className = 'form-done';
            done.tabIndex = -1;
            done.innerHTML = '<h3></h3><p>Your message has reached us. Our team will reach you within one hour to collect your requirements.</p><p>Forgot something? <a>Email us</a>.</p>';
            done.querySelector('h3').textContent = 'Thanks, ' + data.get('name').trim() + '.';
            done.querySelector('a').href = document.querySelector('.contact-direct a').href;
            form.replaceWith(done);
            done.focus();
            return;
        }
        button.disabled = false;
        button.textContent = label;
        status.innerHTML = 'We couldn\'t confirm that your message arrived. Please try again, or <a>email us</a> instead. What you typed is still here.';
        status.querySelector('a').href = document.querySelector('.contact-direct a').href;
        status.hidden = false;
    });
})();

/* =============================================================
   MOTION: hero rotator
   All of it no-ops under prefers-reduced-motion.
   ============================================================= */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Hero capability rotator -------------------------------------
(function initRotator() {
    const track = document.getElementById('rotatorTrack');
    if (!track) return;
    const items = track.querySelectorAll('.rotator-item');
    if (items.length < 2 || reduceMotion) return;

    // Clone the first item so the wrap-around slides forward instead of
    // snapping backwards through the whole list.
    track.appendChild(items[0].cloneNode(true));

    let i = 0;
    const step = () => items[0].getBoundingClientRect().height;
    // Keep the caret right after the current phrase
    const fit = () => { track.parentElement.style.width = items[i % items.length].offsetWidth + 'px'; };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(fit);
    setInterval(() => {
        i++;
        track.style.transform = `translateY(-${i * step()}px)`;
        fit();
        if (i === items.length) {
            setTimeout(() => {
                track.style.transition = 'none';
                track.style.transform = 'translateY(0)';
                // force reflow so the transition re-applies cleanly
                void track.offsetHeight;
                track.style.transition = '';
                i = 0;
            }, 560);
        }
    }, 2200);
})();


// --- Stagger the service cards and the label scan ---------------
(function initStagger() {
    document.querySelectorAll('.services-grid .fade-in').forEach((el, i) => {
        el.style.setProperty('--stagger', (i * 0.09) + 's');
    });
})();

/* =============================================================
   TEAM SLIDER — scroll-snap track with arrows, dots & keyboard
   ============================================================= */
(function initTeamSlider() {
    const track = document.getElementById('teamTrack');
    const prev = document.getElementById('teamPrev');
    const next = document.getElementById('teamNext');
    const dots = document.getElementById('teamDots');
    if (!track || !prev || !next || !dots) return;

    const slides = Array.from(track.querySelectorAll('.team-slide'));
    if (!slides.length) return;

    // One dot per slide, built from the DOM so the two never drift apart.
    slides.forEach((slide, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'team-dot';
        dot.setAttribute('role', 'tab');
        dot.setAttribute('aria-label', 'Show team member ' + (i + 1));
        dot.addEventListener('click', () => scrollToIndex(i));
        dots.appendChild(dot);
    });

    const step = () => {
        const first = slides[0].getBoundingClientRect().width;
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        return first + gap;
    };

    const currentIndex = () => Math.round(track.scrollLeft / step());

    function scrollToIndex(i) {
        const max = slides.length - 1;
        track.scrollTo({ left: Math.min(Math.max(i, 0), max) * step(), behavior: 'smooth' });
    }

    function sync() {
        const i = currentIndex();
        // scrollLeft maxes out before the last index when several slides are
        // visible at once, so derive the end state from scroll extent instead.
        const atStart = track.scrollLeft <= 1;
        const atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - 1;
        prev.disabled = atStart;
        next.disabled = atEnd;
        Array.from(dots.children).forEach((d, di) => {
            d.setAttribute('aria-current', String(di === i));
        });
    }

    prev.addEventListener('click', () => scrollToIndex(currentIndex() - 1));
    next.addEventListener('click', () => scrollToIndex(currentIndex() + 1));

    track.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); scrollToIndex(currentIndex() + 1); }
        if (e.key === 'ArrowLeft')  { e.preventDefault(); scrollToIndex(currentIndex() - 1); }
    });

    let raf = null;
    track.addEventListener('scroll', () => {
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(sync);
    });
    window.addEventListener('resize', sync);
    sync();
})();

/* =============================================================
   CHATBOT — "Digi" quick assistant
   Saves leads through the same endpoint as the contact form.
   ============================================================= */
const CONTACT_EMAIL = 'digicreaturetechnologies@gmail.com';

const chatFlow = {
    start: {
        bot: "Hi, I'm Digi, an automated assistant, so I can answer the basics and pass your details to the team. What do you need help with?",
        options: [
            { label: "Tracking leads and follow-ups", next: 'leads' },
            { label: "A website", next: 'website' },
            { label: "Automating a task", next: 'automation' },
            { label: "SEO", next: 'seo' },
            { label: "Something else", next: 'other' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    leads: {
        bot: "Our starter setup is ₹3,999. You get one enquiry form, one list of leads with stages like New, Follow-up and Won, and reminders so nobody is forgotten.\n\nAny paid tools are extra, and we'd tell you first.",
        options: [
            { label: "Set this up for me", next: 'lead_name' },
            { label: "I need a bigger CRM", next: 'software' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    automation: {
        bot: "Tell us about a job you repeat often, like copying details between apps. We'll look at how it's done now and say if it's worth automating. The price depends on the job.",
        options: [
            { label: "Describe my task", next: 'lead_name' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    other: {
        bot: "No problem. Is it one of these?",
        options: [
            { label: "An online store", next: 'store' },
            { label: "Custom software", next: 'software' },
            { label: "Collecting or cleaning data", next: 'data' },
            { label: "Something different", next: 'human' }
        ]
    },
    website: {
        bot: "A business website starts at ₹10,000, one-time, or ₹3,999 for a single landing page. That covers the design, a phone-friendly build, enquiry form, WhatsApp button and basic SEO.\n\nDomain and server (hosting) charges are extra. We'll tell you what they cost before you pay for anything.",
        options: [
            { label: "Send me a quote", next: 'lead_name' },
            { label: "How long does it take?", next: 'timeline' },
            { label: "See your work", next: 'work' }
        ]
    },
    store: {
        bot: "Online stores start at ₹89,000 on Shopify, WooCommerce or custom code, including payments, shipping and stock setup. Domain, hosting and platform charges are extra.\n\nWant us to look at your project?",
        options: [
            { label: "Yes, send me a quote", next: 'lead_name' },
            { label: "How long does it take?", next: 'timeline' },
            { label: "See your work", next: 'work' }
        ]
    },
    seo: {
        bot: "An SEO audit is ₹999. We check your site and send you a list of fixes, most important first.\n\nMonthly SEO starts at ₹25,000. It takes months rather than days, and nobody can promise a ranking.",
        options: [
            { label: "Look at my site", next: 'lead_name' },
            { label: "See all prices", next: 'pricing' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    software: {
        bot: "We build CRMs, lead trackers and internal tools, starting at ₹1,49,000. We look at how your team works today first, then build around that.",
        options: [
            { label: "Discuss my idea", next: 'lead_name' },
            { label: "What about our data?", next: 'privacy' },
            { label: "See your work", next: 'work' }
        ]
    },
    data: {
        bot: "We collect information from public websites and PDFs, clean it up and deliver it as a sheet, database or API. We check each source's terms of use before we start.\n\nThe price depends on the project.",
        options: [
            { label: "Get a quote", next: 'lead_name' },
            { label: "What about our data?", next: 'privacy' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    timeline: {
        bot: "It depends on the size of the project and how soon we get your content and feedback. You'll get a timeline with your quote, and we'll tell you early if anything changes.",
        options: [
            { label: "Get a quote", next: 'lead_name' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    privacy: {
        bot: "Your data stays yours. We only ask for the access we need, and we're happy to sign an NDA or data-processing terms before you share anything.",
        options: [
            { label: "OK, let's talk", next: 'lead_name' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    pricing: {
        bot: "Our starting prices:\n• Lead capture setup: ₹3,999\n• Landing page: ₹3,999\n• SEO audit: ₹999\n• Website maintenance: ₹999 a month\n• Business website: ₹10,000\n• Online stores: ₹89,000\n• Custom software: ₹1,49,000\n• Monthly SEO: ₹25,000\n• Automation and data work: quoted per project\n\nDomain and server charges are extra. You'll get an itemised quote before anything starts.",
        options: [
            { label: "Send me a quote", next: 'lead_name' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    work: {
        bot: "Live now:\n• MoneyMindTool, a site of free financial calculators\n• Om Shakti Catering Services, a website for a catering business\n\nStill building:\n• A CRM for tracking leads\n• A tool that collects public data",
        options: [
            { label: "Tell me more", next: 'lead_name' },
            { label: "See prices", next: 'pricing' },
            { label: "Talk to a person", next: 'human' }
        ]
    },
    human: {
        bot: "Of course. Email us, or leave your details here and our team will reach you within one hour to collect your requirements.",
        options: [
            { label: "Send an email", action: 'email' },
            { label: "Share my details", next: 'lead_name' }
        ]
    },
    lead_name: {
        bot: "Sure. What's your name?",
        input: { type: 'text', placeholder: 'Your name', field: 'name', validate: v => v.trim().length >= 2 || 'Please enter your name', next: 'lead_email' }
    },
    lead_email: {
        bot: "Thanks {name}! What email should we send it to?",
        input: { type: 'email', placeholder: 'you@brand.com', field: 'email', validate: v => /.+@.+\..+/.test(v) || "That email doesn't look right. Could you check it?", next: 'lead_phone' }
    },
    lead_phone: {
        bot: "Got it. Phone or WhatsApp number? (Optional. Type 'skip' to skip.)",
        input: { type: 'tel', placeholder: '+91 ...', field: 'phone', optional: true, next: 'lead_message' }
    },
    lead_message: {
        bot: "Last thing: what do you need help with? Your timeline and budget are useful too.",
        input: { type: 'text', placeholder: 'Share project details...', field: 'message', optional: true, next: 'submitting' }
    },
    submitting: { action: 'submit' },
    done: {
        bot: "Thanks {name}! Your details are saved. Our team will reach you within one hour to collect your requirements.",
        options: [
            { label: "Close chat", action: 'close' }
        ]
    },
    error: {
        bot: "Sorry, something went wrong on our side. Please try the contact form below, or email us directly.",
        options: [
            { label: "Send an email", action: 'email' },
            { label: "Start over", next: 'start' }
        ]
    }
};

const chat = {
    launcher: document.getElementById('chatLauncher'),
    launcherIcon: document.getElementById('chatLauncherIcon'),
    launcherIconHtml: document.getElementById('chatLauncherIcon').innerHTML,
    badge: document.getElementById('chatBadge'),
    panel: document.getElementById('chatPanel'),
    close: document.getElementById('chatClose'),
    body: document.getElementById('chatBody'),
    form: document.getElementById('chatForm'),
    input: document.getElementById('chatInput'),
    send: document.getElementById('chatSend'),
    state: 'start',
    lead: { name: '', email: '', phone: '', message: '' },
    started: false,
    currentInput: null
};

function openChat() {
    chat.panel.classList.add('open');
    chat.launcher.setAttribute('aria-expanded', 'true');
    chat.launcherIcon.textContent = '✕';
    chat.badge.style.display = 'none';
    if (!chat.started) {
        chat.started = true;
        setTimeout(() => runStep('start'), 280);
    }
}

function closeChat() {
    chat.panel.classList.remove('open');
    chat.launcher.setAttribute('aria-expanded', 'false');
    chat.launcherIcon.innerHTML = chat.launcherIconHtml;
}

chat.launcher.addEventListener('click', () => {
    chat.panel.classList.contains('open') ? closeChat() : openChat();
});
chat.close.addEventListener('click', closeChat);

function appendMessage(text, who = 'bot') {
    const msg = document.createElement('div');
    msg.className = 'chat-msg ' + who;
    msg.textContent = text;
    chat.body.appendChild(msg);
    chat.body.scrollTop = chat.body.scrollHeight;
    return msg;
}

function appendTyping() {
    const t = document.createElement('div');
    t.className = 'chat-typing';
    t.innerHTML = '<span></span><span></span><span></span>';
    chat.body.appendChild(t);
    chat.body.scrollTop = chat.body.scrollHeight;
    return t;
}

function appendOptions(options) {
    const wrap = document.createElement('div');
    wrap.className = 'chat-options';
    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-option';
        btn.textContent = opt.label;
        btn.addEventListener('click', () => handleOption(opt));
        wrap.appendChild(btn);
    });
    chat.body.appendChild(wrap);
    chat.body.scrollTop = chat.body.scrollHeight;
    return wrap;
}

function clearOptions() {
    chat.body.querySelectorAll('.chat-options').forEach(el => el.remove());
}

function handleOption(opt) {
    clearOptions();
    appendMessage(opt.label, 'user');

    if (opt.action === 'email') {
        location.href = 'mailto:' + CONTACT_EMAIL;
        // Keep the conversation usable — the options were just cleared and
        // the text input is disabled on option steps, so re-offer the choices.
        const step = chatFlow[chat.state];
        if (step && step.options) appendOptions(step.options);
        return;
    }
    if (opt.action === 'close') {
        closeChat();
        return;
    }
    if (opt.next) runStep(opt.next);
}

function fillTemplate(str) {
    return str.replace(/\{(\w+)\}/g, (_, k) => chat.lead[k] || '');
}

async function runStep(stateKey) {
    chat.state = stateKey;
    const step = chatFlow[stateKey];
    if (!step) return;

    // Submission state
    if (step.action === 'submit') {
        await submitLead();
        return;
    }

    const typing = appendTyping();
    await wait(700);
    typing.remove();

    if (step.bot) appendMessage(fillTemplate(step.bot), 'bot');

    if (step.options) {
        chat.input.disabled = true;
        chat.send.disabled = true;
        chat.input.placeholder = 'Pick an option above...';
        appendOptions(step.options);
    } else if (step.input) {
        chat.currentInput = step.input;
        chat.input.disabled = false;
        chat.send.disabled = false;
        chat.input.type = step.input.type || 'text';
        chat.input.placeholder = step.input.placeholder || 'Type a reply...';
        chat.input.value = '';
        setTimeout(() => chat.input.focus(), 50);
    }
}

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

chat.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = chat.input.value.trim();
    const cfg = chat.currentInput;
    if (!cfg) return;

    // Optional skip
    if (cfg.optional && (value === '' || value.toLowerCase() === 'skip')) {
        appendMessage('Skipped', 'user');
        chat.lead[cfg.field] = '';
    } else {
        if (!value) return;
        if (cfg.validate) {
            const result = cfg.validate(value);
            if (result !== true) {
                appendMessage(result, 'bot');
                chat.body.scrollTop = chat.body.scrollHeight;
                return;
            }
        }
        chat.lead[cfg.field] = value;
        appendMessage(value, 'user');
    }
    chat.input.value = '';
    chat.input.disabled = true;
    chat.send.disabled = true;
    chat.currentInput = null;
    runStep(cfg.next);
});

async function submitLead() {
    const typing = appendTyping();
    const result = await postLead(buildLead(chat.lead, 'Chatbot (Digi)'));
    typing.remove();
    runStep(result.success ? 'done' : 'error');
}

/* Mobile menu */
(function () {
    const toggle = document.getElementById('navToggle');
    const links = document.getElementById('navLinks');
    if (!toggle || !links) return;
    const setOpen = (open) => {
        links.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', () => setOpen(!links.classList.contains('open')));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.nav')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && links.classList.contains('open')) { setOpen(false); toggle.focus(); }
    });
})();
