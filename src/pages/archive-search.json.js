import issues from '../data/issue-index'

// Download plain text only when somebody starts a keyword search.
export function GET() {
  return Response.json(Object.fromEntries(issues.map(({ i, text }) => [i, text])))
}
