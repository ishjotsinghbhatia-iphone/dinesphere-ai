"use client";

import { useState } from "react";
import { Star, MessageSquareReply, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface AdminReviewRow {
  id: string;
  reviewer_name: string;
  rating: number;
  comment: string | null;
  staff_reply: string | null;
  is_published: boolean;
  created_at: string;
  dish_name: string | null;
}

export function ReviewsManager({
  initialReviews,
}: {
  initialReviews: AdminReviewRow[];
}) {
  const [reviews, setReviews] = useState(initialReviews);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function togglePublish(r: AdminReviewRow) {
    const res = await fetch("/api/v1/admin/reviews", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: r.id, is_published: !r.is_published }),
    });
    if (res.ok) {
      setReviews((prev) =>
        prev.map((x) =>
          x.id === r.id ? { ...x, is_published: !x.is_published } : x
        )
      );
      setFeedback(`Updated visibility for ${r.reviewer_name}'s review.`);
    }
  }

  async function replyToReview(r: AdminReviewRow) {
    const reply = prompt(
      `Write official restaurant reply to ${r.reviewer_name}:`,
      r.staff_reply ?? "Thank you for dining with Urban Zaika Café!"
    );
    if (reply === null) return;

    const res = await fetch("/api/v1/admin/reviews", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: r.id, staff_reply: reply.trim() }),
    });
    if (res.ok) {
      setReviews((prev) =>
        prev.map((x) =>
          x.id === r.id ? { ...x, staff_reply: reply.trim() } : x
        )
      );
      setFeedback(`Saved reply to ${r.reviewer_name}.`);
    }
  }

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Customer Feedback & Reviews ({reviews.length})
          </h1>
          <p className="text-sm text-stone-500">
            Average rating: <strong>{avgRating} / 5.0</strong> • Reply to guests or moderate storefront visibility.
          </p>
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {reviews.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm text-stone-900">
                    {r.reviewer_name}
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {r.dish_name ? `${r.dish_name} • ` : ""}
                    {new Date(r.created_at).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="warning">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                    {r.rating}.0
                  </Badge>
                  <Badge variant={r.is_published ? "success" : "outline"}>
                    {r.is_published ? "Public" : "Hidden"}
                  </Badge>
                </div>
              </div>

              {r.comment ? (
                <p className="text-xs text-stone-700 leading-relaxed">
                  &ldquo;{r.comment}&rdquo;
                </p>
              ) : null}

              {r.staff_reply ? (
                <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-2.5 text-xs text-stone-800">
                  <strong className="text-[#C2410C]">Urban Zaika Reply:</strong>{" "}
                  {r.staff_reply}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-stone-100">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void togglePublish(r)}
                >
                  {r.is_published ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Publish
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void replyToReview(r)}
                >
                  <MessageSquareReply className="h-3.5 w-3.5" />
                  {r.staff_reply ? "Edit Reply" : "Reply"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
