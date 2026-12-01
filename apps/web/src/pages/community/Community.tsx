import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle, PlayCircle, Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Spinner, Textarea, cx } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { date, titleCase } from "../../lib/format";
import type { Article, Author, ForumPostSummary, Paged } from "../../lib/types";

function AuthorName({ a }: { a: Author }) {
  return (
    <span className="font-medium text-stone-700">
      {a.name} {a.role === "DOCTOR" && <Badge tone="green">Doctor</Badge>}
    </span>
  );
}

export function Forum() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [composing, setComposing] = useState(false);
  const posts = useQuery({ queryKey: ["forum", q], queryFn: () => api.get<Paged<ForumPostSummary>>(`/forum?pageSize=50&q=${encodeURIComponent(q)}`) });
  return (
    <div>
      <PageHeader
        title="Community"
        subtitle="Ask questions, share tips and experiences with patients and doctors."
        action={user && user.role !== "ADMIN" && <Button onClick={() => setComposing(true)}>New post</Button>}
      />
      <div className="relative mb-5 max-w-md">
        <Search className="absolute left-3 top-2.5 size-5 text-stone-400" />
        <Input className="pl-10" placeholder="Search discussions" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {posts.isLoading && <Spinner />}
      {posts.data?.items.length === 0 && <Empty title="No posts yet" />}
      <div className="space-y-3">
        {posts.data?.items.map((p) => (
          <Link key={p.id} to={`/community/${p.id}`} className="block">
            <Card className="hover:border-leaf-300">
              <h2 className="font-semibold">{p.title}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-stone-600">{p.excerpt}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-stone-500">
                <AuthorName a={p.author} />
                <span>{date(p.createdAt)}</span>
                <span className="flex items-center gap-1">
                  <Heart className={cx("size-4", p.likedByMe && "fill-red-500 text-red-500")} /> {p.likeCount}
                </span>
                <span className="flex items-center gap-1">
                  <MessageCircle className="size-4" /> {p.commentCount}
                </span>
                {p.tags.map((t) => (
                  <Badge key={t}>#{t}</Badge>
                ))}
              </div>
            </Card>
          </Link>
        ))}
      </div>
      {composing && <Composer onClose={() => setComposing(false)} />}
    </div>
  );
}

function Composer({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const m = useMutation({
    mutationFn: () => api.post<{ id: number }>("/forum", { title, body, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["forum"] });
      navigate(`/community/${p.id}`);
    },
  });
  return (
    <Modal open onClose={onClose} title="New post">
      <div className="space-y-3">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What's on your mind?">
          <Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Field label="Tags" hint="Comma separated, e.g. pitta, diet">
          <Input value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        <ErrorNote error={m.error} />
        <div className="flex justify-end">
          <Button loading={m.isPending} onClick={() => m.mutate()}>
            Post
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface PostDetail {
  id: number;
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
  author: Author;
  likeCount: number;
  likedByMe: boolean;
  comments: { id: number; body: string; createdAt: string; author: Author }[];
}

export function ForumPost() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [comment, setComment] = useState("");
  const q = useQuery({ queryKey: ["post", id], queryFn: () => api.get<PostDetail>(`/forum/${id}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["post", id] });
  const like = useMutation({ mutationFn: () => api.post(`/forum/${id}/like`), onSuccess: refresh });
  const add = useMutation({
    mutationFn: () => api.post(`/forum/${id}/comments`, { body: comment }),
    onSuccess: () => {
      setComment("");
      refresh();
    },
  });
  const delComment = useMutation({ mutationFn: (cid: number) => api.del(`/forum/comments/${cid}`), onSuccess: refresh });
  const delPost = useMutation({ mutationFn: () => api.del(`/forum/${id}`), onSuccess: () => navigate("/community") });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data!;
  const canDelete = (authorId: number) => user && (user.id === authorId || user.role === "ADMIN");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/community" className="text-sm text-leaf-700 hover:underline">
        ← Community
      </Link>
      <Card>
        <h1 className="font-display text-2xl font-semibold">{p.title}</h1>
        <p className="mt-1 text-sm text-stone-500">
          <AuthorName a={p.author} /> · {date(p.createdAt)}
        </p>
        <p className="mt-4 whitespace-pre-line text-stone-800">{p.body}</p>
        <div className="mt-4 flex items-center gap-3">
          <Button size="sm" variant="secondary" disabled={!user} onClick={() => like.mutate()}>
            <Heart className={cx("size-4", p.likedByMe && "fill-red-500 text-red-500")} /> {p.likeCount}
          </Button>
          {p.tags.map((t) => (
            <Badge key={t}>#{t}</Badge>
          ))}
          {canDelete(p.author.id) && (
            <button className="ml-auto text-sm text-red-600 hover:underline" onClick={() => confirm("Delete this post?") && delPost.mutate()}>
              Delete
            </button>
          )}
        </div>
      </Card>
      <section>
        <h2 className="mb-3 font-semibold">{p.comments.length} replies</h2>
        <div className="space-y-3">
          {p.comments.map((c) => (
            <Card key={c.id} className="p-4">
              <p className="text-sm text-stone-500">
                <AuthorName a={c.author} /> · {date(c.createdAt)}
                {canDelete(c.author.id) && (
                  <button className="float-right text-red-600 hover:underline" onClick={() => delComment.mutate(c.id)}>
                    Delete
                  </button>
                )}
              </p>
              <p className="mt-1 whitespace-pre-line">{c.body}</p>
            </Card>
          ))}
        </div>
        {user ? (
          <div className="mt-4 space-y-2">
            <Textarea rows={3} placeholder="Write a reply" value={comment} onChange={(e) => setComment(e.target.value)} />
            <ErrorNote error={add.error} />
            <Button disabled={!comment.trim()} loading={add.isPending} onClick={() => add.mutate()}>
              Reply
            </Button>
          </div>
        ) : (
          <p className="mt-4 text-sm">
            <Link to="/login" className="text-leaf-700 underline">
              Sign in
            </Link>{" "}
            to reply.
          </p>
        )}
      </section>
    </div>
  );
}

const KINDS = ["", "ARTICLE", "BLOG", "VIDEO", "TALK"] as const;

export function Learn() {
  const [kind, setKind] = useState<string>("");
  const q = useQuery({ queryKey: ["articles", kind], queryFn: () => api.get<Article[]>(`/articles${kind ? `?kind=${kind}` : ""}`) });
  return (
    <div>
      <PageHeader title="Learn" subtitle="Research articles, blogs, videos and expert talks from Ayurvedic doctors." />
      <div className="mb-5 flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1 sm:w-fit">
        {KINDS.map((k) => (
          <button key={k} onClick={() => setKind(k)} className={cx("rounded-lg px-4 py-1.5 text-sm font-medium", kind === k ? "bg-white shadow-sm" : "text-stone-600")}>
            {k ? `${titleCase(k)}s` : "All"}
          </button>
        ))}
      </div>
      {q.isLoading && <Spinner />}
      {q.data?.length === 0 && <Empty title="Nothing here yet" />}
      <div className="grid gap-5 md:grid-cols-2">
        {q.data?.map((a) => (
          <Link key={a.id} to={`/learn/${a.id}`}>
            <Card className="h-full hover:border-leaf-300">
              <div className="flex items-center gap-2">
                <Badge tone="green">{titleCase(a.kind)}</Badge>
                {a.mediaUrl && <PlayCircle className="size-4 text-leaf-600" />}
              </div>
              <h2 className="mt-2 font-semibold">{a.title}</h2>
              <p className="mt-1 text-sm text-stone-600">{a.summary}</p>
              <p className="mt-3 text-sm text-stone-500">
                {a.author.name} · {date(a.createdAt)}
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function ArticleDetail() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ["article", id], queryFn: () => api.get<Article>(`/articles/${id}`) });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const a = q.data!;
  return (
    <article className="mx-auto max-w-3xl">
      <Link to="/learn" className="text-sm text-leaf-700 hover:underline">
        ← Learn
      </Link>
      <Badge tone="green">{titleCase(a.kind)}</Badge>
      <h1 className="mt-2 font-display text-3xl font-semibold">{a.title}</h1>
      <p className="mt-2 text-stone-500">
        {a.author.name} · {date(a.createdAt)}
      </p>
      <p className="mt-6 text-lg text-stone-700">{a.summary}</p>
      <div className="mt-6 whitespace-pre-line leading-relaxed text-stone-800">{a.body}</div>
      {a.mediaUrl && (
        <a href={a.mediaUrl} target="_blank" rel="noreferrer noopener" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-leaf-600 px-4 py-2 font-medium text-white">
          <PlayCircle className="size-5" /> Open media
        </a>
      )}
    </article>
  );
}
