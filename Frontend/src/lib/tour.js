// The guided tour of the room: where the camera stops and what is said there.
// Plain data (no React, no three.js). `use` names what the stop's button opens.
export const TOUR = [
  { id: 'welcome', view: 'room', title: 'Welcome to my room', text: 'Everything in here can be used. This tour shows you what is where, in under a minute.' },
  { id: 'desk', view: 'desk', title: 'The computers', text: 'Three monitors with a working desktop: my resume, my projects, a terminal and a browser.', use: 'desk', button: 'Use the computer' },
  { id: 'shelf', view: 'shelf', title: 'The bookshelf', text: 'Seven books you can take down and read: my story, my experience, my open source work and more.', use: 'shelf', button: 'Take a book' },
  { id: 'pc', view: 'pc', title: 'Inside the PC', text: 'Each part stands for tools I work with. You can change the colour of its lights, too.', use: 'pc', button: 'Look inside' },
  { id: 'board', view: 'board', title: 'The whiteboard', text: 'It shows how an order travels through a trading system. You can draw on it.', use: 'board', button: 'Draw on it' },
  { id: 'holo', view: 'holo', title: 'The projector', text: 'That small hologram is me. Step into the studio and talk with my virtual assistant.', use: 'studio', button: 'Enter the studio' },
]
