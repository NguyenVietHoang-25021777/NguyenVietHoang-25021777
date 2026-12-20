import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = resolve(ROOT, 'profile/config.json');
const OUTPUT_PATH = resolve(ROOT, 'profile/data/github.json');

const PROFILE_QUERY = `
query($login: String!) {
  user(login: $login) {
    followers {
      totalCount
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
          }
        }
      }
    }
  }
}
`;

const REPOS_QUERY = `
query($login: String!, $after: String) {
  user(login: $login) {
    repositories(
      first: 100
      after: $after
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        primaryLanguage {
          name
          color
        }
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphql(token, query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-cards-generator',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${json.errors.map((e) => e.message).join('; ')}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping GitHub API fetch (cards will use sample data).');
    process.exit(0);
  }

  const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  const login = config.username;

  const profileData = await graphql(token, PROFILE_QUERY, { login });
  const user = profileData?.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  let stars = 0;
  const languageTotals = new Map();
  const repoLanguages = {};

  let after = null;
  let hasNextPage = true;
  while (hasNextPage) {
    const repoData = await graphql(token, REPOS_QUERY, { login, after });
    const connection = repoData.user.repositories;
    for (const repo of connection.nodes || []) {
      stars += repo.stargazerCount || 0;
      if (repo.primaryLanguage?.name) {
        repoLanguages[repo.name] = {
          name: repo.primaryLanguage.name,
          color: repo.primaryLanguage.color || null,
        };
      }
      for (const edge of repo.languages?.edges || []) {
        const name = edge.node?.name;
        if (!name || !edge.size) continue;
        const prev = languageTotals.get(name) || { name, color: edge.node.color || null, bytes: 0 };
        prev.bytes += edge.size;
        if (!prev.color && edge.node.color) prev.color = edge.node.color;
        languageTotals.set(name, prev);
      }
    }
    hasNextPage = Boolean(connection.pageInfo?.hasNextPage);
    after = connection.pageInfo?.endCursor || null;
  }

  const totalBytes = [...languageTotals.values()].reduce((sum, item) => sum + item.bytes, 0);
  const languages = [...languageTotals.values()]
    .sort((a, b) => b.bytes - a.bytes)
    .map((item) => ({
      ...item,
      percent: totalBytes > 0 ? (item.bytes / totalBytes) * 100 : 0,
    }));

  const contrib = user.contributionsCollection;
  const output = {
    fetchedAt: new Date().toISOString(),
    username: login,
    stats: {
      commits: (contrib.totalCommitContributions || 0) + (contrib.restrictedContributionsCount || 0),
      prs: user.pullRequests?.totalCount ?? contrib.totalPullRequestContributions ?? 0,
      issues: user.issues?.totalCount ?? contrib.totalIssueContributions ?? 0,
      stars,
      repos: user.repositories?.totalCount ?? 0,
      followers: user.followers?.totalCount ?? 0,
    },
    languages,
    repoLanguages,
    calendar: contrib.contributionCalendar,
  };

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for ${login} to profile/data/github.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
