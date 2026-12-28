// Facts used across the site. Anything in [brackets] is a placeholder that Eklavya replaces
// before launch. Don't add real facts here (wins, roles, dates) until Eklavya provides them.
export const site = {
  name: 'Eklavya Nathani',
  role: 'UI/UX Designer',
  description: 'Eklavya Nathani is a UI/UX designer in Kolkata who designs apps, websites and brand identities.',
  // Eklavya's wording from 2026-12-01.
  shortText:
    'A Computer Science Engineering student who loves designing intentional and intuitive experiences and bringing them to life with AI tools.',
  about: '[about me]',
  email: 'eklavya.nathani@gmail.com',
  resume: '/Eklavya-Nathani-Resume.pdf',
  linkedin: 'https://www.linkedin.com/in/eklavya-nathani-16135a196/' as string | null,
  // The two groups of work on the canvas. Where they sit is in src/config/canvas-layout.ts.
  areas: {
    product: { heading: 'UI/UX Design', line: 'Apps and websites, designed screen by screen in Figma' },
    brand: { heading: 'Brand Design', line: 'Logos, labels and identities for a drink and a pizza shop' },
  },
  credits: [
    { label: 'Paper texture: Paper002 from ambientCG, CC0', href: 'https://ambientcg.com/view?id=Paper002' },
  ],
};
