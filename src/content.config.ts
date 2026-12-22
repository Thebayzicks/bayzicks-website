// The rules for your writing. If a file is missing something, the build stops
// and tells you which file to fix.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const question = z.object({ question: z.string(), answer: z.string() });

// Courses to take after a lesson or role. Links are written as [name](address).
const course = z.object({ course: z.string(), from: z.string(), time: z.string().optional(), certificate: z.string() });
const learningPath = z.object({
  intro: z.string().optional(),
  checked: z.string(), // when someone last checked the courses
  note: z.string().optional(),
  free: z.array(course).default([]),
  steps: z.array(z.object({ name: z.string(), free: z.array(course) })).default([]), // for a lesson that is all about courses
  paidOption: z.string().optional(), // one line, used in the libraries
  paid: z.array(z.object({ course: z.string(), from: z.string(), pay: z.string(), why: z.string() })).default([]),
  after: z.string().optional(), // a warning shown after the paid courses
}).optional();

const dictionary = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/dictionary' }),
  schema: z.object({
    title: z.string(),
    note: z.string().optional(), // "Short for ..." or "Also called ..."
    group: z.string(),
    tags: z.array(z.string()),
    oneLine: z.string(),
    related: z.array(z.string()).default([]),
    quickCheck: question.extend({ choices: z.array(z.string()).optional() }).optional(),
    interview: z.string().optional(), // "Say it in an interview"
  }),
});

// Each role folder has one role.md (about the role) and numbered lesson files.
const roles = defineCollection({
  loader: glob({ pattern: '*/role.md', base: './src/content/roles' }),
  schema: z.object({ title: z.string(), group: z.string(), order: z.number(), summary: z.string(), learningPath }),
});

const lessons = defineCollection({
  loader: glob({ pattern: '*/[0-9]*.md', base: './src/content/roles' }),
  schema: z.object({
    title: z.string(),
    lesson: z.number(),
    words: z.array(z.string()).default([]),
    quiz: z.array(question).optional(),
    stackTables: z.boolean().default(false), // on phones, wide tables become one card per row
  }),
});

// goDeeper is the folder name of another library to send readers to.
// Each library folder has one library.md (its home page) and numbered lesson files.
const libraries = defineCollection({
  loader: glob({ pattern: '*/library.md', base: './src/content/libraries' }),
  schema: z.object({ title: z.string(), order: z.number(), summary: z.string() }),
});

const libraryLessons = defineCollection({
  loader: glob({ pattern: '*/[0-9]*.md', base: './src/content/libraries' }),
  schema: z.object({ title: z.string(), lesson: z.number(), words: z.array(z.string()).default([]), learningPath, goDeeper: z.string().optional() }),
});

const guides = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/guides' }),
  schema: z.object({
    title: z.string(),
    category: z.string(),
    summary: z.string(),
    date: z.coerce.date(),
    link: z.string().optional(), // send readers to a page that already exists
  }),
});

const tools = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/tools' }),
  schema: z.object({
    name: z.string(),
    category: z.string(),
    url: z.string(),
    affiliate: z.boolean().default(false),
    freePlan: z.boolean().default(false),
    bestFor: z.string().optional(),
    words: z.array(z.string()).default([]), // dictionary file names, like crm
    roles: z.array(z.string()).default([]), // role folder names
  }),
});

export const collections = { dictionary, roles, lessons, libraries, libraryLessons, guides, tools };
