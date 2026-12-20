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

// Re-export the one-page media kit PDF when its figures or copy change.
export const audience = { subscribers: '8,000+', opens: '25-35%', clicks: '6-12%' }
export const copy = { title: 80, description: 160 }
const usd = amount => '$' + amount.toLocaleString('en-US')
const standard = 300
const two = 550
const four = 1000
export const rates = {
  standard: usd(standard), featured: usd(450), two: usd(two), four: usd(four)
}
export const savings = { two: usd(2 * standard - two), four: usd(4 * standard - four) }

export const classifieds = {
  state: 'interest',
  price: usd(13),
  slots: 'one game and one tool',
  copyLimit: 150,
  launch: 'January 2027',
  bookingUrl: ''
}

export const canBook = classifieds.state === 'open' && Boolean(classifieds.bookingUrl)
