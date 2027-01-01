// app/i/[id]/page.tsx
import { notFound } from 'next/navigation';
import { InsightCopy } from '../../components/RichText';
import insights from '../../data/insights.json';
import type { Metadata, ResolvingMetadata } from 'next';
import { absoluteUrl } from '../../lib/site';
import BackLink from '../../components/BackLink';
import ViewerChart from '../../components/ViewerChart';
import editions from '../../data/native.json';
import ChartZoom from '../../components/ChartZoom';
import React from 'react';

type Insight = {
  id: number;
  date?: string;
  publishedAt?: string;
  category: string;
  categoryColor?: string;
  storyType?: string;
  title: string;
  summary?: string;
  fullContent?: string;
  chartPath?: string;
  chartHeight?: string;
  chartNote?: string;
  secondaryChart?: { path: string; caption: string };
  sources?: { label: string; url: string }[];
  relatedIds?: number[];
  actionView?: {
    horizon: string;
    stance: string;
    catalyst: string;
    invalidation: string;
  };
};

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return (insights as Insight[]).map((i) => ({ id: String(i.id) }));
}

function findPost(id: string): Insight | undefined {
  const num = Number(id);
  if (Number.isNaN(num)) return undefined;
  return (insights as Insight[]).find((p) => p.id === num);
}

function summarize(i: Insight, max = 160): string {
  const text = i.summary || i.fullContent || '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

function normalizeSrc(path?: string): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('http')) return path;
  return path.startsWith('/') ? path : `/${path}`;
}

function formatInsightTime(post: Insight): string {
  if (!post.publishedAt) return post.date || '';
  const parsed = new Date(post.publishedAt);
  if (Number.isNaN(parsed.getTime())) return post.date || post.publishedAt;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Toronto',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(parsed);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value || '';
  return `${part('day')}-${part('month')}-${part('year')} · ${part('hour')}:${part('minute')} ET`;
}


export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> },
  _parent: ResolvingMetadata
): Promise<Metadata> {
  const { id } = await params;  // ✅ On attend la Promise ICI
  const post = findPost(id);
  if (!post) return {};

  const title = post.title;
  const description = summarize(post);
  const normalized = normalizeSrc(post.chartPath);
  const ogImage = normalized
    ? absoluteUrl(normalized)
    : absoluteUrl(`/i/${id}/opengraph-image`);  // ✅ Utilise 'id' ici, pas 'params.id'

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      url: absoluteUrl(`/i/${id}`),  // ✅ Et ici aussi
      images: [{ url: ogImage }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}
// APRÈS
export default async function InsightPage({ 
  params, searchParams
}: { 
  params: Promise<{ id: string }>;searchParams:Promise<{edition?:string}>
}) {
  const { id } = await params;
  const selected=Number((await searchParams).edition);
  if(!findPost(id))return notFound();
  return <Article id={id} selected={selected}/>;
}
import Article from './Article';
