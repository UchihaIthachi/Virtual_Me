// Plain facts the room shows on its screens and in its desktop. No code, so the
// shell (lib/deskShell.js) and its tests can read them without a browser.
export const SITE = 'https://harshanalf.netlify.app'
export const LINKS = {
  github: 'https://github.com/UchihaIthachi',
  linkedin: 'https://www.linkedin.com/in/harshana-lakshara/',
  portfolio: `${SITE}/portfolio`,
  projects: `${SITE}/portfolio#projects`,
  skills: `${SITE}/portfolio#skills`,
  journey: `${SITE}/journey?mode=dev`,
  oss: `${SITE}/open-source`,
  resume: `${SITE}/resume`,
}
// Project names as they appear on the portfolio.
export const PROJECTS = ['Trading Gateway to the Colombo Stock Exchange', 'PNR Generation Service (ISA)', 'Go gRPC GraphQL Microservices', 'Serverless Auction Platform', 'GoTogether', 'PaperMind', 'Interactive 3D Portfolio']
// Merged open-source work, the same lines as the terminal picture on the centre monitor.
export const MERGED = [
  ['jaeger', 'bound the tool-name label'],
  ['camel-k', 'NATS JetStream scaler'],
  ['banyandb', 'accept any-case bearer'],
  ['keda', 'onlyReadyPods option'],
  ['kgateway', 'build_info metric'],
]
// The resume PDFs the portfolio serves.
export const RESUMES = [
  ['general', 'General'],
  ['backend', 'Backend'],
  ['devops', 'DevOps'],
  ['fullstack', 'Full stack'],
  ['web3', 'Web3'],
  ['full', 'Full CV'],
]
export const resumeUrl = (id) => `${SITE}/${id}-resume.pdf`
