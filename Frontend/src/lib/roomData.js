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
// Each project's own page on the portfolio, and the main tools it uses (as listed there).
const ABOUT = {
  'Trading Gateway to the Colombo Stock Exchange': ['cal-trading-gateway', ['Java', 'PostgreSQL']],
  'PNR Generation Service (ISA)': ['isa-pnr-service', ['Java', 'Spring Boot', 'Kafka', 'Prometheus']],
  'Go gRPC GraphQL Microservices': ['go-grpc-graphql-multi-tenant-microservices', ['Go', 'GraphQL', 'PostgreSQL', 'Docker']],
  'Serverless Auction Platform': ['serverless-auction-platform', ['Node.js', 'AWS Lambda', 'DynamoDB']],
  GoTogether: ['go-together', ['Next.js', 'Go', 'Spring Boot', 'PostgreSQL']],
  PaperMind: ['papermind', ['Python', 'LangChain', 'Gemini']],
  'Interactive 3D Portfolio': ['portfolio-3d', ['React', 'Three.js', 'Vite']],
}
export const projectUrl = (name) => (ABOUT[name] ? `${SITE}/project/${ABOUT[name][0]}` : LINKS.projects)
export const projectTech = (name) => ABOUT[name]?.[1] || []
// the logo that goes with each open-source project below: its own, or its foundation's
export const OSS_LOGO = { jaeger: 'Jaeger', 'camel-k': 'Apache', banyandb: 'Apache', keda: 'CNCF', kgateway: 'CNCF' }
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
