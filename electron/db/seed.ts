/**
 * Sample data: categories + ~20 practical notes. Runs ONCE per database (flag in app_meta),
 * including on existing databases. Never touches the user's own notes: it only inserts.
 * See docs/database.md → "Seed data".
 */
import type { DatabaseSync } from 'node:sqlite';
import type { CategoryColor } from '../../shared/contracts';
import { htmlToText } from '../../shared/html-text';

const SEED_KEY = 'seed.v1';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const code = (lang: string, src: string) =>
  `<pre class="language-${lang}"><code>${esc(src.replace(/^\n/, '').replace(/\n\s*$/, ''))}</code></pre>`;
const p = (s: string) => `<p>${s}</p>`;
const ul = (...items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const h = (s: string) => `<h2>${s}</h2>`;

export const SEED_CATEGORIES: { name: string; color: CategoryColor }[] = [
  { name: 'Docker', color: 'sky' },
  { name: 'VPS', color: 'slate' },
  { name: 'DevOps', color: 'teal' },
  { name: 'AWS', color: 'sand' },
  { name: 'Collection Framework', color: 'plum' },
  { name: 'Java', color: 'clay' },
  { name: 'Spring Boot', color: 'sage' },
  { name: 'Medium Notes', color: 'rose' },
  { name: 'LinkedIn', color: 'sky' },
];

interface SeedNote {
  title: string;
  category: string;
  pinned?: boolean;
  html: string;
}

export const SEED_NOTES: SeedNote[] = [
  // ── Docker
  {
    title: 'Docker cleanup commands',
    category: 'Docker',
    pinned: true,
    html:
      p('Free disk space when the machine fills up with old images and stopped containers.') +
      code('bash', `
docker system df                 # what is using space
docker container prune -f        # stopped containers
docker image prune -a -f         # unused images
docker volume prune -f           # unused volumes (careful!)
docker builder prune -f          # build cache`) +
      p('<strong>Tip:</strong> <code>docker system prune -a --volumes</code> does everything at once. Never run it on a server with data volumes you need.'),
  },
  {
    title: 'Multi-stage Dockerfile for Spring Boot',
    category: 'Docker',
    html:
      p('Build with Maven in one stage, run on a small JRE image in the next. The final image has no build tools.') +
      code('docker', `
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`) +
      ul('Copy <code>pom.xml</code> first so dependency layers are cached.', 'Add a <code>.dockerignore</code> with <code>target/</code> and <code>.git/</code>.'),
  },
  {
    title: 'docker compose: app + Postgres',
    category: 'Docker',
    html:
      code('yaml', `
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: app
      POSTGRES_PASSWORD: change-me
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
  api:
    build: .
    ports: ["8080:8080"]
    depends_on:
      db:
        condition: service_healthy
volumes:
  pgdata:`) + p('<code>depends_on</code> with <code>service_healthy</code> waits until Postgres really accepts connections.'),
  },
  // ── VPS
  {
    title: 'Transfer files between VPS and local',
    category: 'VPS',
    pinned: true,
    html:
      h('Pull a folder from the server') +
      code('bash', `rsync -avz --progress user@vps:/var/www/site ./backup/`) +
      h('Push a build to the server') +
      code('bash', `rsync -avz --delete ./dist/ user@vps:/var/www/site/`) +
      p('Single files: <code>scp file.zip user@vps:/tmp/</code>. Add <code>-e "ssh -p 2222"</code> for a custom SSH port.'),
  },
  {
    title: 'New VPS hardening checklist',
    category: 'VPS',
    html:
      ul(
        'Create a sudo user and add your SSH key.',
        'Disable password + root login in <code>/etc/ssh/sshd_config</code>.',
        'Enable the firewall: allow only 22, 80, 443.',
        'Turn on unattended security upgrades.',
        'Install fail2ban.',
      ) +
      code('bash', `
sudo ufw default deny incoming
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
sudo apt install fail2ban unattended-upgrades -y`),
  },
  // ── DevOps
  {
    title: 'GitHub Actions: build and test on every push',
    category: 'DevOps',
    html:
      code('yaml', `
name: ci
on: [push, pull_request]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: '21', cache: maven }
      - run: mvn -B verify`) + p('Cache Maven dependencies with <code>cache: maven</code>, which saves about a minute per run.'),
  },
  {
    title: 'Git branching cheat sheet',
    category: 'DevOps',
    html:
      code('bash', `
git switch -c feature/login       # new branch
git fetch origin && git rebase origin/main
git push -u origin feature/login
git commit --amend --no-edit      # fix last commit (before pushing)
git stash push -m "wip" && git stash pop`) +
      p('Prefer small pull requests. Rebase only your own unpublished commits.'),
  },
  // ── AWS
  {
    title: 'S3 CLI essentials',
    category: 'AWS',
    html:
      code('bash', `
aws s3 ls s3://my-bucket/
aws s3 cp report.pdf s3://my-bucket/reports/
aws s3 sync ./site s3://my-bucket --delete
aws s3 presign s3://my-bucket/reports/report.pdf --expires-in 3600`) +
      p('<code>presign</code> creates a temporary download link. Nothing has to be made public.'),
  },
  {
    title: 'IAM least-privilege policy example',
    category: 'AWS',
    html:
      p('Allow one app to read and write only its own S3 prefix:') +
      code('json', `
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:PutObject"],
    "Resource": "arn:aws:s3:::my-bucket/app-data/*"
  }]
}`) + ul('Never use root access keys.', 'Prefer IAM roles over long-lived keys on EC2/ECS.'),
  },
  {
    title: 'EC2 cost-saving checklist',
    category: 'AWS',
    html: ul(
      'Stop dev instances at night (Instance Scheduler).',
      'Right-size with Compute Optimizer suggestions.',
      'Use Savings Plans for steady workloads.',
      'Delete unattached EBS volumes and old snapshots.',
      'Move from gp2 to gp3 volumes: cheaper and faster.',
    ),
  },
  // ── Collection Framework
  {
    title: 'HashMap internals in 5 points',
    category: 'Collection Framework',
    html:
      ul(
        'Array of buckets; index = <code>hash(key) &amp; (n - 1)</code>.',
        'Collisions are stored as a linked list, which becomes a red-black tree after 8 entries (Java 8+).',
        'Default capacity 16, load factor 0.75, so it resizes at 12 entries.',
        'Keys need consistent <code>equals()</code> and <code>hashCode()</code>.',
        'Not thread-safe: use <code>ConcurrentHashMap</code>.',
      ) +
      code('java', `
Map<String, Integer> counts = new HashMap<>();
for (String w : words) counts.merge(w, 1, Integer::sum);`),
  },
  {
    title: 'List vs Set vs Map: when to use which',
    category: 'Collection Framework',
    html:
      `<table><thead><tr><th>Need</th><th>Use</th></tr></thead><tbody>
<tr><td>Ordered, duplicates allowed</td><td>ArrayList</td></tr>
<tr><td>Unique items, fast lookup</td><td>HashSet</td></tr>
<tr><td>Unique + sorted</td><td>TreeSet</td></tr>
<tr><td>Unique + insertion order</td><td>LinkedHashSet</td></tr>
<tr><td>Key → value</td><td>HashMap / TreeMap</td></tr>
<tr><td>FIFO queue / stack</td><td>ArrayDeque</td></tr></tbody></table>`,
  },
  {
    title: 'ConcurrentHashMap tips',
    category: 'Collection Framework',
    html: code('java', `
ConcurrentMap<String, LongAdder> hits = new ConcurrentHashMap<>();
hits.computeIfAbsent(path, k -> new LongAdder()).increment();

// atomic update
cache.compute(key, (k, old) -> old == null ? load(k) : old);`) +
      p('Avoid <code>if (!map.containsKey(k)) map.put(k, v)</code>. It is not atomic; use <code>putIfAbsent</code> or <code>computeIfAbsent</code>.'),
  },
  // ── Java
  {
    title: 'Java Streams cheat sheet',
    category: 'Java',
    pinned: true,
    html: code('java', `
List<String> names = people.stream()
    .filter(p -> p.age() >= 18)
    .map(Person::name)
    .sorted()
    .toList();

Map<String, List<Person>> byCity = people.stream()
    .collect(Collectors.groupingBy(Person::city));

double avg = people.stream().mapToInt(Person::age).average().orElse(0);`),
  },
  {
    title: 'Records and virtual threads (Java 21)',
    category: 'Java',
    html:
      code('java', `
record Point(int x, int y) {
  Point {
    if (x < 0 || y < 0) throw new IllegalArgumentException("negative");
  }
}

try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
  urls.forEach(u -> executor.submit(() -> fetch(u)));
}`) + p('Virtual threads suit blocking I/O. Keep CPU-heavy work on a normal fixed thread pool.'),
  },
  // ── Spring Boot
  {
    title: 'Spring Boot REST controller template',
    category: 'Spring Boot',
    html: code('java', `
@RestController
@RequestMapping("/api/notes")
@RequiredArgsConstructor
class NoteController {
  private final NoteService service;

  @GetMapping("/{id}")
  NoteDto get(@PathVariable long id) { return service.get(id); }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  NoteDto create(@Valid @RequestBody CreateNote req) { return service.create(req); }
}`),
  },
  {
    title: 'Profiles and externalized config',
    category: 'Spring Boot',
    html:
      code('yaml', `
# application.yml
spring:
  profiles:
    active: \${APP_PROFILE:dev}
---
spring:
  config:
    activate:
      on-profile: prod
  datasource:
    url: \${DB_URL}`) + p('Run with <code>APP_PROFILE=prod java -jar app.jar</code>. Secrets come from environment variables, never from git.'),
  },
  {
    title: 'Actuator health and metrics',
    category: 'Spring Boot',
    html:
      code('yaml', `
management:
  endpoints.web.exposure.include: health,info,metrics,prometheus
  endpoint.health.probes.enabled: true`) +
      p('Kubernetes probes: <code>/actuator/health/liveness</code> and <code>/actuator/health/readiness</code>.'),
  },
  // ── Medium Notes
  {
    title: 'Medium article ideas',
    category: 'Medium Notes',
    html: ul(
      'How I cut our Docker image from 700 MB to 90 MB',
      'HashMap internals explained with drawings',
      'A 10-minute VPS hardening routine',
      'Virtual threads: when they help and when they don’t',
    ) + p('Format: problem → before/after numbers → code → takeaway.'),
  },
  {
    title: 'Draft: Streams mistakes I keep seeing',
    category: 'Medium Notes',
    html:
      h('Outline') +
      ul('Using <code>forEach</code> to build lists', 'Side effects inside <code>map</code>', 'Parallel streams on small data', '<code>Optional.get()</code> without a check') +
      code('java', `// instead of forEach + add
List<String> upper = names.stream().map(String::toUpperCase).toList();`),
  },
  // ── LinkedIn
  {
    title: 'LinkedIn post: shipped WinNotes',
    category: 'LinkedIn',
    html:
      p('Built a small offline notes app this week 📝') +
      ul('Angular 17 + Material', 'Electron for Windows', 'SQLite stored on the user’s PC, no cloud', 'Rich text with code highlighting') +
      p('Biggest lesson: a strict Content-Security-Policy broke production CSS while dev mode looked fine. Always test the packaged build. #angular #electron #buildinpublic'),
  },
  {
    title: 'LinkedIn profile checklist',
    category: 'LinkedIn',
    html: ul(
      'Headline: role + main stack + what you help with.',
      'About: 3 short paragraphs and one number-backed achievement.',
      'Featured: pin 2 best posts or projects.',
      'Skills: top 5 match the jobs you want.',
      'Post once a week; reply to comments within a day.',
    ),
  },
];

/**
 * Sample notes get sample dates spread over the last ~6 weeks (deterministic, by position),
 * so the Overview dashboard shows a realistic history on a fresh install. Every 3rd note
 * was "edited" a few days after it was created. Dates never lie in the future.
 */
function sampleDates(i: number, now: number): { created: string; updated: string } {
  const DAY = 86_400_000;
  const total = SEED_NOTES.length;
  const daysAgo = Math.round(((total - 1 - i) * 40) / (total - 1)); // 40 … 0
  const created = now - daysAgo * DAY - ((i * 37) % 9) * 3_600_000; // vary the hour a little
  const edited = i % 3 === 0 ? Math.min(now, created + (1 + (i % 4)) * DAY) : created;
  return { created: new Date(created).toISOString(), updated: new Date(edited).toISOString() };
}

export function runSeed(db: DatabaseSync): void {
  const done = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(SEED_KEY);
  if (done) return;

  db.exec('BEGIN');
  try {
    const insertCat = db.prepare('INSERT OR IGNORE INTO categories (name, color) VALUES (?, ?)');
    for (const c of SEED_CATEGORIES) insertCat.run(c.name, c.color);

    const idOf = db.prepare('SELECT id FROM categories WHERE name = ?');
    const insertNote = db.prepare(
      `INSERT INTO notes (title, content, content_text, pinned, category_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const now = Date.now();
    SEED_NOTES.forEach((n, i) => {
      const cat = idOf.get(n.category) as { id: number } | undefined;
      const { created, updated } = sampleDates(i, now);
      insertNote.run(n.title, n.html, htmlToText(n.html), n.pinned ? 1 : 0, cat?.id ?? null, created, updated);
    });
    db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?)').run(SEED_KEY, new Date().toISOString());
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
