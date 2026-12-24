import issues from '../data/issue-index'

export function GET() {
  return Response.json(Object.fromEntries(issues.map(({ i, groups }) => [i, groups])))
}
