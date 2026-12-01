import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { forbidden, notFound } from "../lib/errors.js";
import { idParam, paged, pagination } from "../lib/http.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";
import { verifyAccessToken } from "../lib/tokens.js";

export const forumRouter = Router();
export const articlesRouter = Router();

const author = { select: { id: true, firstName: true, lastName: true, role: true } } as const;
const displayName = (u: { firstName: string; lastName: string; role: string }) =>
  u.role === "DOCTOR" ? `Dr. ${u.firstName} ${u.lastName}` : `${u.firstName} ${u.lastName.charAt(0)}.`;

/** Optional auth: lets public endpoints know who is looking (for "liked by me"). */
function viewerId(req: Parameters<typeof currentUser>[0]): number | null {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return null;
  try {
    return verifyAccessToken(h.slice(7)).sub;
  } catch {
    return null;
  }
}

/* ---------- forum (FR24-FR26) ---------- */

forumRouter.get("/", async (req, res) => {
  const { page, pageSize, q, tag } = pagination
    .extend({ q: z.string().trim().max(80).optional(), tag: z.string().trim().toLowerCase().max(30).optional() })
    .parse(req.query);
  const where: Prisma.ForumPostWhereInput = {
    isHidden: false,
    tags: tag ? { has: tag } : undefined,
    OR: q ? [{ title: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }] : undefined,
  };
  const me = viewerId(req);
  const [posts, total] = await Promise.all([
    prisma.forumPost.findMany({
      where,
      include: {
        author,
        _count: { select: { comments: { where: { isHidden: false } }, likes: true } },
        likes: me ? { where: { userId: me }, select: { userId: true } } : false,
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.forumPost.count({ where }),
  ]);
  res.json(
    paged(
      posts.map((p) => ({
        id: p.id,
        title: p.title,
        excerpt: p.body.slice(0, 240),
        tags: p.tags,
        createdAt: p.createdAt,
        author: { id: p.author.id, name: displayName(p.author), role: p.author.role },
        commentCount: p._count.comments,
        likeCount: p._count.likes,
        likedByMe: Array.isArray(p.likes) && p.likes.length > 0,
      })),
      total,
      page,
      pageSize,
    ),
  );
});

forumRouter.get("/:id", async (req, res) => {
  const me = viewerId(req);
  const p = await prisma.forumPost.findFirst({
    where: { id: idParam(req), isHidden: false },
    include: {
      author,
      comments: { where: { isHidden: false }, include: { author }, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true } },
    },
  });
  if (!p) throw notFound("Post");
  const liked = me ? await prisma.postLike.findUnique({ where: { postId_userId: { postId: p.id, userId: me } } }) : null;
  res.json({
    id: p.id,
    title: p.title,
    body: p.body,
    tags: p.tags,
    createdAt: p.createdAt,
    author: { id: p.author.id, name: displayName(p.author), role: p.author.role },
    likeCount: p._count.likes,
    likedByMe: !!liked,
    comments: p.comments.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      author: { id: c.author.id, name: displayName(c.author), role: c.author.role },
    })),
  });
});

forumRouter.post("/", authenticate, requireRole("PATIENT", "DOCTOR"), async (req, res) => {
  const data = z
    .object({
      title: z.string().trim().min(5).max(200),
      body: z.string().trim().min(10).max(10_000),
      tags: z.array(z.string().trim().toLowerCase().min(2).max(30)).max(5).default([]),
    })
    .parse(req.body);
  const post = await prisma.forumPost.create({ data: { ...data, authorId: currentUser(req).sub } });
  res.status(201).json(post);
});

forumRouter.delete("/:id", authenticate, async (req, res) => {
  const me = currentUser(req);
  const post = await prisma.forumPost.findUnique({ where: { id: idParam(req) } });
  if (!post) throw notFound("Post");
  if (post.authorId !== me.sub && me.role !== "ADMIN") throw forbidden();
  await prisma.forumPost.delete({ where: { id: post.id } });
  res.status(204).end();
});

forumRouter.post("/:id/comments", authenticate, async (req, res) => {
  const { body } = z.object({ body: z.string().trim().min(1).max(5000) }).parse(req.body);
  const post = await prisma.forumPost.findFirst({ where: { id: idParam(req), isHidden: false } });
  if (!post) throw notFound("Post");
  const c = await prisma.forumComment.create({ data: { postId: post.id, authorId: currentUser(req).sub, body } });
  res.status(201).json(c);
});

forumRouter.delete("/comments/:id", authenticate, async (req, res) => {
  const me = currentUser(req);
  const c = await prisma.forumComment.findUnique({ where: { id: idParam(req) } });
  if (!c) throw notFound("Comment");
  if (c.authorId !== me.sub && me.role !== "ADMIN") throw forbidden();
  await prisma.forumComment.delete({ where: { id: c.id } });
  res.status(204).end();
});

/** Toggle like. */
forumRouter.post("/:id/like", authenticate, async (req, res) => {
  const userId = currentUser(req).sub;
  const postId = idParam(req);
  const key = { postId_userId: { postId, userId } };
  const existing = await prisma.postLike.findUnique({ where: key });
  if (existing) await prisma.postLike.delete({ where: key });
  else await prisma.postLike.create({ data: { postId, userId } });
  res.json({ liked: !existing, likeCount: await prisma.postLike.count({ where: { postId } }) });
});

/* moderation (FR26) */
forumRouter.get("/admin/all", authenticate, requireRole("ADMIN"), async (_req, res) => {
  const posts = await prisma.forumPost.findMany({
    include: { author, _count: { select: { comments: true, likes: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  res.json(posts.map((p) => ({ ...p, author: { id: p.author.id, name: displayName(p.author), role: p.author.role } })));
});

forumRouter.patch("/:id/moderate", authenticate, requireRole("ADMIN"), async (req, res) => {
  const { isHidden } = z.object({ isHidden: z.boolean() }).parse(req.body);
  res.json(await prisma.forumPost.update({ where: { id: idParam(req) }, data: { isHidden } }));
});

forumRouter.patch("/comments/:id/moderate", authenticate, requireRole("ADMIN"), async (req, res) => {
  const { isHidden } = z.object({ isHidden: z.boolean() }).parse(req.body);
  res.json(await prisma.forumComment.update({ where: { id: idParam(req) }, data: { isHidden } }));
});

/* ---------- research articles, blogs, videos (FR27, FR28) ---------- */

const articleSchema = z.object({
  kind: z.enum(["ARTICLE", "BLOG", "VIDEO", "TALK"]).default("ARTICLE"),
  title: z.string().trim().min(5).max(200),
  summary: z.string().trim().min(10).max(400),
  body: z.string().trim().min(20).max(50_000),
  mediaUrl: z.url().nullable().optional(),
  isPublished: z.boolean().default(true),
});

articlesRouter.get("/", async (req, res) => {
  const { kind, q } = z
    .object({ kind: z.enum(["ARTICLE", "BLOG", "VIDEO", "TALK"]).optional(), q: z.string().trim().max(80).optional() })
    .parse(req.query);
  const items = await prisma.article.findMany({
    where: {
      isPublished: true,
      kind,
      OR: q ? [{ title: { contains: q, mode: "insensitive" } }, { summary: { contains: q, mode: "insensitive" } }] : undefined,
    },
    include: { author },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  res.json(items.map(({ body: _b, ...a }) => ({ ...a, author: { id: a.author.id, name: displayName(a.author) } })));
});

articlesRouter.get("/mine", authenticate, requireRole("DOCTOR", "ADMIN"), async (req, res) => {
  res.json(await prisma.article.findMany({ where: { authorId: currentUser(req).sub }, orderBy: { createdAt: "desc" } }));
});

articlesRouter.get("/:id", async (req, res) => {
  const a = await prisma.article.findFirst({ where: { id: idParam(req), isPublished: true }, include: { author } });
  if (!a) throw notFound("Article");
  res.json({ ...a, author: { id: a.author.id, name: displayName(a.author) } });
});

articlesRouter.post("/", authenticate, requireRole("DOCTOR", "ADMIN"), async (req, res) => {
  const data = articleSchema.parse(req.body);
  res.status(201).json(await prisma.article.create({ data: { ...data, authorId: currentUser(req).sub } }));
});

articlesRouter.put("/:id", authenticate, requireRole("DOCTOR", "ADMIN"), async (req, res) => {
  const me = currentUser(req);
  const a = await prisma.article.findUnique({ where: { id: idParam(req) } });
  if (!a) throw notFound("Article");
  if (a.authorId !== me.sub && me.role !== "ADMIN") throw forbidden();
  res.json(await prisma.article.update({ where: { id: a.id }, data: articleSchema.partial().parse(req.body) }));
});

articlesRouter.delete("/:id", authenticate, requireRole("DOCTOR", "ADMIN"), async (req, res) => {
  const me = currentUser(req);
  const a = await prisma.article.findUnique({ where: { id: idParam(req) } });
  if (!a) throw notFound("Article");
  if (a.authorId !== me.sub && me.role !== "ADMIN") throw forbidden();
  await prisma.article.delete({ where: { id: a.id } });
  res.status(204).end();
});
