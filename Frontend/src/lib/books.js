// The books on the room's shelf: what is written in them and what kind of book each one is.
// Everything here is already public on the portfolio (the About book, /open-source, /projects,
// the experience section). Plain data, so it can be tested and read by a screen reader.
import { LINKS, projectTech, projectUrl, SITE } from './roomData.js'

const story = (n, project, pr, date, title, wrong, before, after, learned) => ({ kicker: `${n} · ${project} #${pr}`, title, body: wrong, flow: { before, after }, note: learned, sub: `Merged ${date}` })
const project = (name, short, body, list) => ({ kicker: 'Project', title: name, body, list, logos: projectTech(name), link: [`Open ${short}`, projectUrl(name)] })
const role = (title, where, dates, metric, metricLabel, story, list, logos) => [
  { kicker: dates, title, sub: where, metric, metricLabel, body: story },
  { kicker: 'What I did', list, logos },
]

/**
 * size: width, height and thickness in the room model's units (1 is about the width of the lamp's table).
 * sides: the pages in reading order. The first is the inside of the front cover, the last the inside of
 * the back cover, so there is always an even number of them.
 */
export const BOOKS = [
  {
    id: 'about',
    name: 'About me',
    kind: 'memoir',
    title: 'The Story So Far',
    line: 'From Moratuwa to the trading floor',
    cover: '#14233f',
    ink: '#e8c37a',
    size: [0.66, 0.9, 0.2],
    sides: [
      { title: "Hi, I'm Harshana", sub: 'Software Engineer, Trading Systems', body: 'I build backend systems that have to be fast, correct and boring in production: order routing, messaging, event-sourced engines. This book is the short story of how I got here.', note: 'Colombo, Sri Lanka' },
      { kicker: 'Chapter 1', title: 'Where it started', body: "I grew up in Panadura and studied at St. John's College (2006–2019). In 2021 I began Computer Science & Engineering at the University of Moratuwa, where the part of software I enjoy most became clear: backend problems such as concurrency, messaging and making things fast.", note: "Dean's List, Semester 6" },
      { kicker: 'Chapter 2', title: 'First system in production', body: 'My internship at Information Systems Associates put my code in front of real airline traffic. I owned a Kafka-backed service that generates booking references for AeroOrder, and it went live.' },
      { kicker: 'Chapter 3', title: 'Building my own', body: 'I co-founded ScaleX, a small software lab, and owned products from start to finish. Our main one, AgriNova, runs inventory and commissions for an agricultural business. Alongside it I joined a research lab at the University of Auckland, remotely.' },
      { kicker: 'Chapter 4', title: 'Where I am now', body: "Today I build CAL's in-house electronic trading platform: a direct gateway to the Colombo Stock Exchange, plus the trading and operations tools around it. Outside work I contribute to open source." },
      { title: 'How I work', list: ['Correctness first: tests that prove the fix, logs that explain the failure', 'Small, reviewable changes over big rewrites', 'Read the code that calls yours before changing it', 'Measure before optimising, and say what the numbers are'] },
      { title: 'What keeps me busy', list: ['Trading systems at CAL', 'Open source: CNCF and Apache projects', 'Studying for the CKA (Kubernetes) and AWS Solutions Architect Associate'] },
      { title: 'To be continued', body: 'Thanks for reading. The next chapter is being written.', link: ['Say hello on LinkedIn', LINKS.linkedin] },
    ],
  },
  {
    id: 'experience',
    name: 'Experience',
    kind: 'ledger',
    title: 'Experience',
    line: 'Four jobs, on the record',
    cover: '#0f4a3a',
    ink: '#f3ead2',
    size: [0.76, 1.08, 0.24],
    sides: [
      { title: 'The record', body: 'Four jobs since December 2024: an airline system in production, a startup, a research lab and a stock-exchange gateway.' },
      { kicker: 'Timeline', list: ['Dec 2024 – May 2026: ISA, Colombo', 'Jul 2025 – Aug 2026: ScaleX, remote', 'Mar 2026 – Aug 2026: University of Auckland, remote', 'Sep 2026 – now: CAL, Colombo'] },
      ...role('Software Engineer, Trading Systems', 'CAL · Colombo', 'Sep 2026 – now', '188', 'exchange certification cases', "Building CAL's in-house electronic trading platform: a direct gateway to the Colombo Stock Exchange and the tools around it.", ["Leading the exchange's 188-case certification (in progress), with a tool that runs and checks each case", 'FIX 5.0 SP2 order routing and drop copy, and a decoder for the MITCH market-data feed', 'Java 21, Chronicle Queue and PostgreSQL; an exchange simulator for testing', 'Automated tests, monitoring and security checks'], ['Java', 'Spring Boot', 'PostgreSQL', 'Prometheus', 'Grafana', 'React']),
      ...role('R&D Engineer (Internship)', 'Empathic Computing Lab, University of Auckland · Remote', 'Mar 2026 – Aug 2026', 'WearOS', 'sensing for mental-health research', 'Worked with a global research team on a phone and watch sensing pipeline for digital mental health.', ['Backend services for sensor data over time', 'Helped design the phone and watch sensing pipeline', 'Turned raw sensor data into features for machine learning', 'Architecture and documentation, delivered on schedule'], ['Go', 'PostgreSQL', 'Kotlin']),
      ...role('Co-founder & Lead Engineer', 'ScaleX · Remote', 'Jul 2025 – Aug 2026', '860+', 'invoices processed in AgriNova', 'Owned several products end to end, from architecture to deployment.', ['AgriNova: inventory and commissions for 5 branches and 329+ products, replacing spreadsheets', '194K+ units tracked', 'Repeat dashboard loads cut from about 384 ms to under 1 ms'], ['Next.js', 'PostgreSQL', 'React']),
      ...role('Software Engineer (Internship)', 'Information Systems Associates · Colombo', 'Dec 2024 – May 2026', '25+ /s', 'booking references per node, under 100 ms', 'Owned a Kafka-backed booking-reference (PNR) service for AeroOrder, live in production.', ['A shared pool of references replacing old Oracle sequences', 'Fixed production Kafka lag and memory leaks', 'Led the move from the old system to the new one, step by step, with gRPC and feature switches', 'Over 90% unit-test coverage'], ['Java', 'Spring Boot', 'Kafka', 'Prometheus', 'Grafana']),
    ],
  },
  {
    id: 'oss',
    name: 'Open source',
    kind: 'field',
    title: 'Open Source Field Notes',
    line: 'Thirteen changes, in plain words',
    cover: '#e2562b',
    ink: '#fff6e6',
    size: [0.62, 0.84, 0.26],
    sides: [
      { title: 'Before you start', body: 'Open source means anyone may read the code and suggest a change. The people who look after a project review it, and if it is good it becomes part of the software. Each page here is one of mine: what was wrong, what happens now, and what I learned.' },
      story(1, 'kubernetes-mcp-server', 1482, '15 Oct 2026', 'A test gave up waiting too early', 'Tests waited half a second for a server to start. On a slow machine they failed although nothing was wrong.', ['Waits up to 0.5 s', 'Slow machine: test fails'], ['Asks every 0.05 s, up to 5 s', 'Runs as soon as it is ready'], 'The smallest fix was the one that got accepted.'),
      story(2, 'kgateway', 14851, '20 Oct 2026', 'Which version is this?', 'Nobody looking at a dashboard could tell which version of kgateway was running.', ['Sees traffic numbers', 'Version? No way to tell'], ['Sees the new build metric', 'Version is on its label'], 'There is a standard pattern for this. Look before writing your own.'),
      story(3, 'kubernetes-mcp-server', 1549, '26 Oct 2026', 'Did every tool list its permissions?', 'Each tool should carry a record of the permissions it needs. Nothing checked that it was there.', ['Record forgotten', 'Nothing notices; it ships'], ['A test checks every tool', 'Missing: the build names it'], 'Say plainly what a test does not cover.'),
      story(4, 'KEDA', 8317, '1 Nov 2026', 'Counting helpers that were not ready', 'KEDA counted copies of a program that had started but could not work yet, and scaled up for them.', ['5 exist, 2 not ready', 'KEDA counts 5'], ['onlyReadyPods is on', 'KEDA counts the 3 ready'], 'New options must keep the old behaviour by default.'),
      story(5, 'KEDA', 8331, '5 Nov 2026', 'The same check in two places', 'Two copies of one rule can drift apart, and then two parts of KEDA would disagree.', ['Two copies of "is it ready?"', 'One edit: they disagree'], ['One shared function', 'Both parts use it'], 'Wait until the earlier work is merged.'),
      story(6, 'Camel K', 6933, '7 Nov 2026', 'Pulsar users did it by hand', 'Camel K writes scaling rules for some message systems by itself. Apache Pulsar was not one of them.', ['Pulsar not recognised', 'User writes rules by hand'], ['Pulsar recognised', 'Copies start when messages pile up'], 'Following the maintainer’s pointer exactly was the fastest route.'),
      story(7, 'Camel K', 6934, '7 Nov 2026', 'How tangled may a function be?', 'The tools that score tangled code were switched off, so nothing held new code back.', ['Write a new function', 'As tangled as you like'], ['Its complexity is scored', 'Over 30: simplify it first'], 'When a maintainer proposes another way, switch quickly.'),
      story(8, 'BanyanDB', 1462, '10 Nov 2026', 'Refused because of a capital letter', 'The web standard allows any capitals in the word "Bearer". The server accepted only one spelling.', ['Sends "bearer" + right token', 'Refused'], ['Any capitals accepted', 'Token still checked exactly'], 'The first bug I found purely by reading code.'),
      story(9, 'BanyanDB', 1465, '13 Nov 2026', 'A timeout with a vague message', 'When a request took too long, people saw only "Query execution failed".', ['Cancelled with plain text', '"Query execution failed"'], ['Cancelled with a real timeout error', '"The request timed out"'], 'Follow one value all the way through the code.'),
      story(10, 'Camel K', 6974, '17 Nov 2026', 'NATS JetStream, by hand too', 'The same gap as Pulsar, for another message system. This feature was my own proposal.', ['JetStream not recognised', 'User writes rules by hand'], ['JetStream recognised', 'Starts with messages, stops when idle'], 'Reading the log line by line found the real problem.'),
      story(11, 'Jaeger', 9997, '24 Nov 2026', 'Steps missing from the picture', 'Jaeger draws the path of a request as a tree. Steps that pointed at each other had no start, so they vanished.', ['A and B point at each other', 'Both missing'], ['Look for steps never reached', 'All of them are shown'], 'When work overlaps, ask and narrow down.'),
      story(12, 'Jaeger', 10311, '19 Dec 2026', 'Made-up names used up the counters', 'Each name in a request got its own counter, even invented ones. There is room for 2,000.', ['Invented names fill all 2,000', 'Real tools lose theirs'], ['10 real tools keep a counter', 'The rest share one'], 'Measure before making a claim.'),
      story(13, 'BanyanDB', 1580, '30 Dec 2026', 'Collecting logs without filling the disk', 'During an incident you want the logs, but a careless copy can fill the disk and make things worse.', ['Copy everything', 'No limit'], ['Pick the time and the source', 'Limits checked before each write'], 'It follows a design I wrote first, which was merged as #1568.'),
      { title: 'How a change gets in', list: ['Find a problem nobody is fixing yet', "Ask, following the project's own rules", 'Write the change, and a test that fails without it', 'Send it with a short, honest explanation', 'Answer the review', 'All automatic checks pass', 'Merged'] },
      { title: 'More to come', body: 'More pull requests are waiting for review right now. The open source page has the longer version of these stories.', link: ['Read the full stories', LINKS.oss] },
    ],
  },
  {
    id: 'projects',
    name: 'Projects',
    kind: 'blueprint',
    title: 'Blueprints',
    line: 'Seven things I built',
    cover: '#1b4f9c',
    ink: '#eaf4ff',
    size: [0.84, 0.78, 0.15],
    sides: [
      { title: 'Seven builds', body: 'One page each. Every page has a link that opens the whole project on my computer, right here in the room.' },
      project('Trading Gateway to the Colombo Stock Exchange', 'Trading Gateway', "CAL's in-house trading platform with a direct connection to the exchange. Private code, so this is the high-level view.", ['Order routing and drop copy over FIX', 'Live market data', 'An exchange simulator for testing']),
      project('PNR Generation Service (ISA)', 'PNR Service', 'Makes airline booking references for AeroOrder. Live in production.', ['25+ per second per node, under 100 ms', 'A shared pool instead of old Oracle sequences']),
      project('Go gRPC GraphQL Microservices', 'Go Microservices', 'A platform of small services in Go that serves many customers from one system.', ['gRPC between services', 'One GraphQL door for the apps']),
      project('Serverless Auction Platform', 'Auction Platform', 'Auctions that run on AWS without a server to look after.', ['Events start each step', 'Scheduled jobs close the auctions']),
      project('GoTogether', 'GoTogether', 'A travel companion for Sri Lanka, with trip plans made by AI and live travel data.', ['Web and mobile apps', 'Small services behind them']),
      project('PaperMind', 'PaperMind', 'Ask questions about research papers and get answers from the papers themselves.', ['Finds the right passages first', 'Then writes the answer from them']),
      project('Interactive 3D Portfolio', '3D Portfolio', 'An island to sail around, a 3D About book and a chat that answers from the site’s own content.', ['The site this room belongs to']),
    ],
  },
  {
    id: 'skills',
    name: 'Skills',
    kind: 'guide',
    title: 'Pocket Guide',
    line: 'Tools, and where I used them',
    cover: '#f2b705',
    ink: '#1d1a12',
    size: [0.52, 0.72, 0.22],
    sides: [
      { title: 'How to use this guide', body: 'A tool only counts if it did real work. So each page says where I used it.' },
      { title: 'Languages', list: ['Java: CAL and ISA', 'Go: open source and Auckland', 'TypeScript: ScaleX', 'Python and Kotlin: projects and research'], logos: ['Java', 'Go', 'TypeScript', 'Python', 'Kotlin'] },
      { title: 'Backend', list: ['Spring Boot: CAL and ISA', 'QuickFIX/J and FIX 5.0 SP2: CAL', 'gRPC: ISA and BanyanDB', 'Event sourcing: CAL'], logos: ['Spring Boot', 'Java', 'Go'] },
      { title: 'Data and messages', list: ['PostgreSQL: CAL, ScaleX, Auckland', 'Kafka: ISA, in production', 'Chronicle Queue: CAL', 'Redis and RabbitMQ: projects'], logos: ['PostgreSQL', 'Kafka', 'Redis', 'RabbitMQ'] },
      { title: 'Running it', list: ['Kubernetes: open source', 'Prometheus and Grafana: CAL and ISA', 'Docker and AWS: projects'], logos: ['Kubernetes', 'Prometheus', 'Grafana', 'Docker', 'AWS'] },
      { title: 'On the screen', list: ['React: CAL and ScaleX', 'Next.js: ScaleX', 'Three.js: this room'], logos: ['React', 'Next.js', 'Three.js', 'Vite'], link: ['All skills', LINKS.skills] },
    ],
  },
  {
    id: 'learning',
    name: 'Learning',
    kind: 'notebook',
    title: 'Study Notes',
    line: 'Degree, courses, articles',
    cover: '#6b3fa0',
    ink: '#ffffff',
    size: [0.62, 0.82, 0.14],
    sides: [
      { title: 'Education', list: ['B.Sc. (Hons) Engineering, Computer Science and Engineering, University of Moratuwa, 2021 to now', "Dean's List, Semester 6", "St. John's College, Panadura, 2006 to 2019"] },
      { title: 'Courses: cloud', list: ['100 Days of DevOps (KodeKloud)', 'Kubernetes, Docker and Git, level 1 (KodeKloud Engineer)', 'Istio Service Mesh (KodeKloud)', 'AWS Solutions Architect Associate course (Udemy)', 'Serverless Framework Bootcamp (Udemy)'], logos: ['Kubernetes', 'Docker', 'AWS'] },
      { title: 'Courses: AI and security', list: ['Fundamentals of Deep Learning (NVIDIA)', 'Large Language Models, levels 1 to 3 (H2O.ai)', 'Agents Course (Hugging Face)', 'Advanced OAuth Security (Udemy)', 'OpenID Connect with Keycloak and Spring Security (Udemy)', 'Neo4j Certified Professional'], link: ['See the certificates', `${SITE}/certificates`] },
      { title: 'Articles I wrote', list: ['The Architecture of Trust: a guide to API security', 'How Kafka Cheated the Two Generals Problem', 'Next.js: The Blueprint for Modern Full-Stack Development'], link: ['Read them', `${SITE}/blog`] },
    ],
  },
  {
    id: 'offduty',
    name: 'Off duty',
    kind: 'manga',
    title: 'Off Duty',
    line: 'Anime, manga and games',
    cover: '#111111',
    ink: '#ffffff',
    size: [0.5, 0.74, 0.18],
    sides: [
      { title: 'Off duty', body: 'When I am not coding or debugging, I love stories that explore philosophy, human nature and wild imagination.' },
      { title: 'Anime', kicker: 'My top three', list: ['Naruto: I love it for its philosophy, and it is pure nostalgia', 'One Piece: long, full of mysteries, and a hero who lives for freedom', 'Jujutsu Kaisen: especially Sukuna, born the strongest and still the most calculating'] },
      { title: 'Manga', kicker: 'My top three', list: ['Berserk: the drama of dreamer versus survivor', 'Chainsaw Man: pure chaos, and more fun than almost anything', 'One Punch Man: god-tier art, unpredictable and funny'] },
      { title: 'Games', kicker: 'Worth your time', list: ['Red Dead Redemption 2: for me the greatest game of all time', 'BioShock Infinite: science, philosophy and that plot twist', 'Wolfenstein: a gripping "what if"'] },
    ],
  },
]
export const bookById = (id) => BOOKS.find((b) => b.id === id) || null
/** sheets of paper in a book, the two covers included: sheet 0 is the front cover, the last one the back cover */
export const sheetsOf = (book) => book.sides.length / 2 + 1
/** the two pages that face each other when `spread` sheets are turned (1 is the first opening) */
export const facing = (book, spread) => [book.sides[spread * 2 - 2], book.sides[spread * 2 - 1]]
/** a page as plain text, for people who listen to it */
export const readAloud = (side) =>
  side
    ? [side.kicker, side.title, side.sub, side.metric && `${side.metric} ${side.metricLabel}`, side.body, ...(side.list || []), side.flow && `Before: ${side.flow.before.join(', ')}. After: ${side.flow.after.join(', ')}.`, side.note]
        .filter(Boolean)
        .map((t) => (/[.!?]$/.test(t) ? t : `${t}.`))
        .join(' ')
    : ''

/** Inside the PC: each part stands for the tools that do that job. at/size: around the case's centre, in model units. */
export const PARTS = [
  { id: 'cpu', name: 'Processor', job: 'It does the thinking', text: 'Java and Go do the thinking in what I build: the trading platform at CAL, the booking service at ISA, and my open source work.', logos: ['Java', 'Spring Boot', 'Go'], at: [-0.22, 0.34, -0.33], size: [0.46, 0.46, 0.3] },
  { id: 'ram', name: 'Memory', job: 'It keeps things moving', text: 'Messages waiting to be handled live here. Kafka did this job in production at ISA; Redis and RabbitMQ do it in my projects.', logos: ['Kafka', 'Redis', 'RabbitMQ'], at: [0.225, 0.34, -0.36], size: [0.32, 0.5, 0.24] },
  { id: 'gpu', name: 'Graphics card', job: 'It draws what you see', text: 'The dealing screen at CAL is React, the ScaleX dashboards are Next.js, and this room is Three.js.', logos: ['React', 'Next.js', 'Three.js'], at: [-0.08, -0.12, -0.25], size: [1.16, 0.2, 0.46] },
  { id: 'fan', name: 'Fans', job: 'They keep it cool', text: 'You cannot fix what you cannot see. Prometheus and Grafana watch over the systems I run, at CAL and before that at ISA.', logos: ['Prometheus', 'Grafana'], at: [-0.6, 0.34, -0.25], size: [0.18, 0.46, 0.46] },
  { id: 'psu', name: 'Power supply', job: 'Everything runs on it', text: 'Docker and Kubernetes keep things running, and Kubernetes is where most of my open source work happens. PostgreSQL keeps the data safe.', logos: ['Docker', 'Kubernetes', 'PostgreSQL'], at: [0, -0.53, -0.22], size: [1.38, 0.29, 0.48] },
]
