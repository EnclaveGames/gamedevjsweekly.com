export const email = 'contact@gamedevjsweekly.com'
export const inquiry = (subject = 'Sponsorship') =>
  'mailto:' + email + '?subject=' + encodeURIComponent(subject + ' - Gamedev.js Weekly') +
  '&body=' + encodeURIComponent('Hi Andrzej,\n\nI’d like to check availability for a Friday issue.\n\nProject and URL: \nPreferred dates: \n')
export const issue = (number) => 'https://gamedevjsweekly.com/' + number
export const sponsors = [
  { name: 'JetBrains', logo: 'jetbrains.svg', number: 670 },
  { name: 'Meshy', logo: 'meshy.svg', number: 675 },
  { name: 'Playgama', logo: 'playgama.png', number: 647 },
  { name: 'Tripo', logo: 'tripo.svg', number: 629 }
]

export const rates = { standard: '$300', featured: '$450', two: '$550', four: '$1,000' }
