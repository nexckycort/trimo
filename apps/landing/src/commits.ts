import { GITHUB_REPO } from './site'

type GitHubCommit = { html_url: string; commit: { message: string } }

const CONVENTIONAL = /^(feat|fix|docs|chore|refactor|test)(\(.+\))?!?: /

export const recentChanges = async (limit = 5) => {
  const response = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/commits?per_page=30`
  ).catch(() => undefined)
  if (!response?.ok) return []
  const commits: GitHubCommit[] = await response.json()
  return commits
    .map((commit) => ({
      subject: commit.commit.message.split('\n')[0] ?? '',
      url: commit.html_url,
    }))
    .filter((change) => CONVENTIONAL.test(change.subject))
    .slice(0, limit)
}
