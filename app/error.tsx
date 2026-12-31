"use client";
import { RoadEnd } from "@/components/journey";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <RoadEnd retry={retry} />;
}
