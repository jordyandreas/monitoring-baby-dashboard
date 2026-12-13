"use client";

import { useState } from "react";
import { FeatureLink } from "@/components/layout/feature-link";
import { childMoreRoutesFor } from "@/components/layout/child-more-routes";
import { format, parseISO } from "date-fns";
import { enUS, id as idLocale } from "date-fns/locale";
import {
  Baby,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  ClipboardList,
  Milk,
  Moon,
  Pencil,
  Pill,
  Ruler,
  Thermometer,
  Trash2,
  Utensils,
  Weight,
  type LucideIcon,
} from "lucide-react";
import { AgeCelebrationCard } from "@/components/child/age-celebration-card";
import { ChildHomeSkeleton, LoadFailed } from "@/components/layout/data-skeletons";
import { LiveGreetingClock } from "@/components/layout/live-greeting-clock";
import { ChildProfileForm } from "@/components/child/child-profile-form";
import { EmphasizedDetail } from "@/components/child/emphasized-detail";
import { NextScheduleStrip } from "@/components/child/next-schedule-card";
import { formatLogWhen, LogForm, NumberField, SubmitButton } from "@/components/child/form-bits";
import { FoodLogForm, MedicineLogForm, PottyLogForm, TemperatureLogForm } from "@/components/child/extra-log-forms";
import {
  DiaperLogForm,
  FeedLogForm,
  PumpLogForm,
  SleepLogForm,
  SleepTracker,
} from "@/components/child/quick-log-forms";
import { DateDayStrip } from "@/components/history/date-day-strip";
import { WhatsAppShareButton } from "@/components/history/whatsapp-share-button";
import { DiaperIcon } from "@/components/icons/diaper-icon";
import { PumpIcon } from "@/components/icons/pump-icon";
import { GenderIcon } from "@/components/pregnancy/baby/gender-icon";
import { useLocale } from "@/components/providers/locale-provider";
import { useChildTracking } from "@/components/providers/child-tracking-provider";
import { useSupabase } from "@/components/providers/supabase-provider";
import { commitSave } from "@/components/ui/save-toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ListEmptyState } from "@/components/ui/list-empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatChildAge } from "@/lib/child/age";
import {
  DEFAULT_CHILD_STORAGE,
  type ChildStorage,
  type DiaperEntry,
  type FeedEntry,
  type PumpEntry,
  type SleepEntry,
} from "@/lib/child/types";
import {
  diaperLastStatuses,
  feedLastStatus,
  formatDuration,
  growthComparison,
  logDates,
  ongoingSleepMinutesOn,
  pumpLastStatus,
  sleepActiveStatus,
  todayTimeline,
  todayTotals,
  type LastLogStatus,
  type TimelineKind,
} from "@/lib/child/summary";
import { formatGrams, gramsToKg, kgToGrams } from "@/lib/child/weight";
import { genderLabel } from "@/lib/i18n/baby";
import { diaperShareText, dayShareText, feedShareText, pumpShareText, sleepShareText } from "@/lib/child/whatsapp-share";
import { getTodayDateStr } from "@/lib/pregnancy/vitamins";
import { saveChildProfile } from "@/services/child.service";
import { deleteDiaper } from "@/services/diapers.service";
import { deleteFeed } from "@/services/feed.service";
import { deleteFood } from "@/services/food.service";
import { deletePump } from "@/services/pump.service";
import { listScheduleReminders } from "@/services/schedule-reminder.service";
import { saveMergedGrowth } from "@/services/growth.service";
import { deleteHealth } from "@/services/health.service";
import { deletePotty } from "@/services/potty.service";
import { deleteSleep } from "@/services/sleep.service";
import { useChildBoard } from "@/hooks/use-child-board";
import { useNow } from "@/hooks/use-now";
import { useRemote } from "@/hooks/use-remote";
import { formatTimeLabel, historyTimeWidth } from "@/utils/time";
import { cn } from "@/utils/cn";

const PAGE_SIZE = 20;

type QuickKind = "feed" | "pump" | "diaper" | "sleep";
type ShortcutKind = QuickKind | "potty";
type LogFilter = "all" | QuickKind;
type IconType = LucideIcon | typeof DiaperIcon | typeof PumpIcon;

const LOG_ICONS: Record<TimelineKind, IconType> = {
  feed: Milk,
  pump: PumpIcon,
  diaper: DiaperIcon,
  sleep: Moon,
  food: Utensils,
  temperature: Thermometer,
  medicine: Pill,
  potty: CircleDot,
};

const LOG_TONE: Record<TimelineKind, string> = {
  feed: "bg-lilac/70 text-lilac-foreground",
  pump: "bg-violet-100 text-violet-800",
  diaper: "bg-amber-100 text-amber-800",
  sleep: "bg-indigo-100 text-indigo-800",
  food: "bg-emerald-100 text-emerald-800",
  temperature: "bg-rose-100 text-rose-800",
  medicine: "bg-violet-100 text-violet-800",
  potty: "bg-sky-100 text-sky-800",
};

export function ChildHome() {
  const { t, locale } = useLocale();
  const { signedIn, requestLogin } = useSupabase();
  const tracking = useChildTracking();
  const { data, ready, error, reload, extrasReady, extrasError, reloadExtras } = useChildBoard(signedIn);
  const schedule = useRemote("schedule", listScheduleReminders, signedIn);
  const [editing, setEditing] = useState(false);
  const [editingLog, setEditingLog] = useState<{ kind: TimelineKind; id: string } | null>(null);
  const [quick, setQuick] = useState<ShortcutKind | null>(null);
  const [logFilter, setLogFilter] = useState<LogFilter>("all");
  const [logPage, setLogPage] = useState(1);
  const [selectedDate, setSelectedDate] = useState(getTodayDateStr);
  const today = getTodayDateStr();

  if (!ready || (error && !data)) {
    return (
      <div className="space-y-6">
        <LiveGreetingClock />
        {!ready ? <ChildHomeSkeleton /> : <LoadFailed onRetry={reload} />}
      </div>
    );
  }
  const board = data ?? DEFAULT_CHILD_STORAGE;
  const todayStats = todayTotals(board, today);
  const timeline = todayTimeline(board, selectedDate, t);
  const profile = board.profile;
  const dfLocale = locale === "id" ? idLocale : enUS;
  const selectedLabel = format(parseISO(selectedDate), "EEEE, dd MMMM yyyy", { locale: dfLocale });
  const dayText = dayShareText(
    {
      name: profile?.name ?? "",
      date: selectedDate,
      dateLabel: selectedLabel,
      feeds: board.feeds,
      diapers: board.diapers,
      potty: board.potty,
      sleeps: board.sleeps,
      growth: board.growth,
      elimination: tracking.elimination,
      locale,
    },
    t,
  );

  const more = childMoreRoutesFor(tracking).map((item) => ({
    href: item.href,
    label: t(item.labelKey),
    icon: item.icon,
  }));

  const shortcuts: { kind: ShortcutKind; label: string; icon: IconType }[] = [
    { kind: "feed", label: t("child.quickFeed"), icon: Milk },
    tracking.elimination === "potty"
      ? { kind: "potty", label: t("nav.potty"), icon: CircleDot }
      : { kind: "diaper", label: t("child.quickDiaper"), icon: DiaperIcon },
    { kind: "pump", label: t("child.quickPump"), icon: PumpIcon },
    { kind: "sleep", label: t("child.quickSleep"), icon: Moon },
  ];

  return (
    <div className="space-y-6">
      <LiveGreetingClock />
      {profile ? <AgeCelebrationCard name={profile.name} birthDate={profile.birthDate} /> : null}
      <section className="rounded-2xl glass-regular p-5">
        {profile && !editing ? (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold tracking-tight">{profile.name}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <GenderIcon gender={profile.gender} className="size-4" />
                  {genderLabel(profile.gender, t)}
                </span>
                <span>· {formatChildAge(profile.birthDate, t)}</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-4 shrink-0" aria-hidden />
                  {t("child.bornOn", {
                    date: format(parseISO(profile.birthDate), "d MMM yyyy", { locale: dfLocale }),
                  })}
                </span>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t("child.editProfile")}
              className="shrink-0 gap-2 rounded-full md:w-auto md:px-3.5"
              onClick={() => {
                if (!signedIn) {
                  requestLogin();
                  return;
                }
                setEditing(true);
              }}
            >
              <Pencil className="size-4" aria-hidden />
              <span className="sr-only md:not-sr-only">{t("child.editProfile")}</span>
            </Button>
          </div>
        ) : signedIn ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">{t("child.profileTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("child.profileHint")}</p>
            </div>
            <ChildProfileForm
              initial={profile}
              onSave={(next) => {
                void commitSave("child", () => saveChildProfile(next), "save", undefined, "profile").then((ok) => {
                  if (ok) setEditing(false);
                });
              }}
              onCancel={profile ? () => setEditing(false) : undefined}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">{t("child.profileTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("child.profileHint")}</p>
            </div>
            <Button type="button" className="min-h-11 rounded-full" onClick={() => requestLogin()}>
              {t("account.signIn")}
            </Button>
          </div>
        )}
      </section>

      <GrowthSnapshot
        name={profile?.name}
        entries={board.growth}
        pending={Boolean(data) && !extrasReady && !extrasError}
        failed={Boolean(data) && !extrasReady && Boolean(extrasError)}
        onRetry={reloadExtras}
      />

      <TodayActivity
        totals={todayStats}
        feeds={board.feeds}
        pumps={board.pumps}
        diapers={board.diapers}
        sleeps={board.sleeps}
      />

      {schedule.ready ? (
        <NextScheduleStrip
          reminders={schedule.data ?? []}
          feeds={board.feeds}
          pumps={board.pumps}
          kinds={["feed", "pump"]}
          showKind
        />
      ) : null}

      <section className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {shortcuts.map((item) => {
            const active = quick === item.kind;
            const Icon = item.icon;
            return (
              <button
                key={item.kind}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (!signedIn) {
                    requestLogin();
                    return;
                  }
                  setQuick(active ? null : item.kind);
                }}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-2xl px-2 py-3.5 text-sm font-semibold",
                  active
                    ? "bg-lilac-deep text-primary-foreground"
                    : "bg-lilac/40 text-lilac-foreground",
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden />
                {item.label}
              </button>
            );
          })}
        </div>
        {quick === "feed" ? <FeedLogForm onSaved={(entry) => setSelectedDate(entry.date)} /> : null}
        {quick === "pump" ? <PumpLogForm onSaved={(entry) => setSelectedDate(entry.date)} /> : null}
        {quick === "diaper" ? <DiaperLogForm onSaved={(entry) => setSelectedDate(entry.date)} /> : null}
        {quick === "potty" ? <PottyLogForm onSaved={(entry) => setSelectedDate(entry.date)} /> : null}
        {quick === "sleep" ? (
          <SleepTracker entries={board.sleeps} onSaved={(entry) => setSelectedDate(entry.date)} />
        ) : null}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
            <div>
              <h2 className="text-lg font-semibold">{t("child.timelineTitle")}</h2>
              <p className="text-sm text-muted-foreground">{selectedLabel}</p>
            </div>
            <WhatsAppShareButton text={dayText} className="shrink-0 sm:hidden" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <WhatsAppShareButton text={dayText} className="hidden sm:grid" />
            <LogFilters
              value={logFilter}
              timeline={timeline}
              onChange={(next) => {
                setLogFilter(next);
                setLogPage(1);
              }}
            />
          </div>
        </div>
        <DateDayStrip
          selectedDate={selectedDate}
          onSelect={(next) => {
            setSelectedDate(next);
            setLogPage(1);
          }}
          markedDates={logDates(board)}
        />
        <TodayLogList
          items={visibleTimeline(timeline, logFilter).map((item) => ({
            ...item,
            shareText: timelineShareText(item, board, t),
          }))}
          filter={logFilter}
          viewingToday={selectedDate === today}
          page={logPage}
          onPage={setLogPage}
          onEdit={(id) => {
            if (!signedIn) {
              requestLogin();
              return;
            }
            const parsed = parseTimelineId(id);
            if (parsed) setEditingLog(parsed);
          }}
          onDelete={(id) => {
            if (!signedIn) {
              requestLogin();
              return;
            }
            const parsed = parseTimelineId(id);
            if (!parsed) return;
            const remove =
              parsed.kind === "feed"
                ? () => deleteFeed(parsed.id)
                : parsed.kind === "pump"
                  ? () => deletePump(parsed.id)
                  : parsed.kind === "diaper"
                    ? () => deleteDiaper(parsed.id)
                    : parsed.kind === "sleep"
                      ? () => deleteSleep(parsed.id)
                      : parsed.kind === "food"
                        ? () => deleteFood(parsed.id)
                        : parsed.kind === "temperature" || parsed.kind === "medicine"
                          ? () => deleteHealth(parsed.id)
                          : () => deletePotty(parsed.id);
            const feature = parsed.kind === "temperature" || parsed.kind === "medicine" ? "health" : parsed.kind;
            void commitSave(feature, remove, "delete", undefined, parsed.kind, undefined, {
              removeId: parsed.id,
            });
          }}
        />
        <LogEditDialog
          editing={editingLog}
          board={board}
          onClose={() => setEditingLog(null)}
          onSavedDate={setSelectedDate}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("child.moreTitle")}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {more.map((item) => {
            const Icon = item.icon;
            return (
              <FeatureLink
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 rounded-2xl glass-regular px-4 py-3 text-sm font-semibold hover:bg-muted/50"
              >
                <Icon className="size-4 text-lilac-deep" aria-hidden />
                {item.label}
              </FeatureLink>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function parseTimelineId(value: string): { kind: TimelineKind; id: string } | null {
  const splitAt = value.indexOf("-");
  if (splitAt <= 0) return null;
  const kind = value.slice(0, splitAt);
  const id = value.slice(splitAt + 1);
  if (!id || !(kind in LOG_ICONS)) return null;
  return { kind: kind as TimelineKind, id };
}

function timelineShareText(
  item: ReturnType<typeof todayTimeline>[number],
  board: ChildStorage,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const parsed = parseTimelineId(item.id);
  if (!parsed) return undefined;
  if (parsed.kind === "feed") {
    const entry = board.feeds.find((row) => row.id === parsed.id);
    return entry ? feedShareText(entry, t) : undefined;
  }
  if (parsed.kind === "pump") {
    const entry = board.pumps.find((row) => row.id === parsed.id);
    return entry ? pumpShareText(entry, t) : undefined;
  }
  if (parsed.kind === "diaper") {
    const entry = board.diapers.find((row) => row.id === parsed.id);
    return entry ? diaperShareText(entry, t) : undefined;
  }
  if (parsed.kind === "sleep") {
    const entry = board.sleeps.find((row) => row.id === parsed.id);
    return entry ? sleepShareText(entry, board.sleeps, t) : undefined;
  }
  return undefined;
}

function TodayLogList({
  items,
  filter,
  viewingToday,
  page,
  onPage,
  onEdit,
  onDelete,
}: {
  items: (ReturnType<typeof todayTimeline>[number] & { shareText?: string })[];
  filter: LogFilter;
  viewingToday: boolean;
  page: number;
  onPage: (page: number) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { t, locale } = useLocale();
  const [pending, setPending] = useState<string | null>(null);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const visible = items.slice(start, start + PAGE_SIZE);

  if (items.length === 0) {
    const EmptyIcon = filter === "all" ? ClipboardList : LOG_ICONS[filter];
    return (
      <ListEmptyState
        icon={EmptyIcon}
        label={<LogEmpty filter={filter} viewingToday={viewingToday} />}
      />
    );
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {visible.map((item) => {
          const Icon = LOG_ICONS[item.kind];
          return (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-2xl glass-regular px-4 py-3 shadow-sm"
            >
              <span
                className={cn(
                  "shrink-0 whitespace-nowrap text-sm font-medium text-muted-foreground tabular-nums",
                  historyTimeWidth(locale),
                )}
              >
                {formatTimeLabel(item.time, locale)}
              </span>
              <span className="h-8 w-px shrink-0 bg-border" aria-hidden />
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full",
                  LOG_TONE[item.kind],
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{item.title}</p>
                <EmphasizedDetail text={item.detail} />
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {item.shareText ? <WhatsAppShareButton text={item.shareText} /> : null}
                <button
                  type="button"
                  aria-label={t("child.edit")}
                  onClick={() => onEdit(item.id)}
                  className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t("child.remove")}
                  onClick={() => setPending(item.id)}
                  className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title={t("child.deleteTitle")}
        description={t("child.deleteBody")}
        confirmLabel={t("child.remove")}
        cancelLabel={t("common.cancel")}
        confirmVariant="destructive"
        onConfirm={() => {
          if (pending) onDelete(pending);
          setPending(null);
        }}
      />
      {pageCount > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label={t("child.pagePrev")}
            disabled={current <= 1}
            onClick={() => onPage(current - 1)}
            className="inline-flex size-9 items-center justify-center rounded-full bg-muted text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <p className="text-sm font-semibold tabular-nums">
            {t("child.pageStatus", { page: current, pages: pageCount })}
          </p>
          <button
            type="button"
            aria-label={t("child.pageNext")}
            disabled={current >= pageCount}
            onClick={() => onPage(current + 1)}
            className="inline-flex size-9 items-center justify-center rounded-full bg-muted text-foreground disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function visibleTimeline(
  items: ReturnType<typeof todayTimeline>,
  filter: LogFilter,
) {
  if (filter === "all") return items;
  return items.filter((item) => item.kind === filter);
}

function LogEditDialog({
  editing,
  board,
  onClose,
  onSavedDate,
}: {
  editing: { kind: TimelineKind; id: string } | null;
  board: ChildStorage;
  onClose: () => void;
  onSavedDate: (date: string) => void;
}) {
  const { t } = useLocale();
  const feed = editing?.kind === "feed" ? board.feeds.find((entry) => entry.id === editing.id) : null;
  const pump = editing?.kind === "pump" ? board.pumps.find((entry) => entry.id === editing.id) : null;
  const diaper = editing?.kind === "diaper" ? board.diapers.find((entry) => entry.id === editing.id) : null;
  const sleep = editing?.kind === "sleep" ? board.sleeps.find((entry) => entry.id === editing.id) : null;
  const food = editing?.kind === "food" ? board.foods.find((entry) => entry.id === editing.id) : null;
  const temperature =
    editing?.kind === "temperature"
      ? board.health.find((entry) => entry.id === editing.id && entry.kind === "temperature")
      : null;
  const medicine =
    editing?.kind === "medicine"
      ? board.health.find((entry) => entry.id === editing.id && entry.kind === "medicine")
      : null;
  const potty = editing?.kind === "potty" ? board.potty.find((entry) => entry.id === editing.id) : null;
  const open = Boolean(feed || pump || diaper || sleep || food || temperature || medicine || potty);
  const title = feed
    ? t("feed.edit")
    : pump
      ? t("pump.edit")
      : diaper
        ? t("diaper.edit")
        : food
          ? t("food.edit")
          : temperature
            ? t("health.temperatureEdit")
            : medicine
              ? t("health.medicineEdit")
              : potty
                ? t("potty.edit")
                : t("sleep.edit");
  const afterSave = (entry: { date: string }) => {
    onSavedDate(entry.date);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[min(90vh,760px)] overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {feed ? <FeedLogForm key={feed.id} initial={feed} onSaved={afterSave} /> : null}
        {pump ? <PumpLogForm key={pump.id} initial={pump} onSaved={afterSave} /> : null}
        {diaper ? <DiaperLogForm key={diaper.id} initial={diaper} onSaved={afterSave} /> : null}
        {sleep ? <SleepLogForm key={sleep.id} initial={sleep} entries={board.sleeps} onSaved={afterSave} /> : null}
        {food ? <FoodLogForm key={food.id} initial={food} onSaved={afterSave} /> : null}
        {temperature ? (
          <TemperatureLogForm key={temperature.id} initial={temperature} onSaved={afterSave} />
        ) : null}
        {medicine ? <MedicineLogForm key={medicine.id} initial={medicine} onSaved={afterSave} /> : null}
        {potty ? <PottyLogForm key={potty.id} initial={potty} onSaved={afterSave} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LogEmpty({ filter, viewingToday }: { filter: LogFilter; viewingToday: boolean }) {
  const { t } = useLocale();
  if (filter === "feed") return t("child.filterEmptyFeed");
  if (filter === "pump") return t("child.filterEmptyPump");
  if (filter === "diaper") return t("child.filterEmptyDiaper");
  if (filter === "sleep") return t("child.filterEmptySleep");
  return viewingToday ? t("child.timelineEmpty") : t("child.emptyDay");
}

function LogFilters({
  value,
  timeline,
  onChange,
}: {
  value: LogFilter;
  timeline: ReturnType<typeof todayTimeline>;
  onChange: (value: LogFilter) => void;
}) {
  const { t } = useLocale();
  const options: { id: LogFilter; label: string }[] = [
    { id: "all", label: t("child.filterAll") },
    { id: "feed", label: t("child.filterFeed") },
    { id: "diaper", label: t("child.filterDiaper") },
    { id: "pump", label: t("child.filterPump") },
    { id: "sleep", label: t("child.filterSleep") },
  ];

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("child.timelineTitle")}>
      {options.map((option) => {
        const active = value === option.id;
        const count =
          option.id === "all"
            ? timeline.length
            : timeline.filter((item) => item.kind === option.id).length;
        const Icon = option.id === "all" ? null : LOG_ICONS[option.id];
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold",
              active
                ? "bg-lilac-deep text-primary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
            {option.label}
            <span className={cn("tabular-nums", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function optionalNumber(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function growthChange(
  current: number,
  previous: number | undefined,
  digits: number,
  unit: string,
): { text: string; tone: "up" | "down" | "same" } | null {
  if (previous === undefined) return null;
  const rounded = Number((current - previous).toFixed(digits));
  const prefix = rounded > 0 ? "+" : "";
  const text = digits === 0 ? formatGrams(rounded) : String(rounded);
  return {
    text: `${prefix}${text} ${unit}`,
    tone: rounded > 0 ? "up" : rounded < 0 ? "down" : "same",
  };
}

function GrowthSnapshot({
  name,
  entries,
  pending,
  failed,
  onRetry,
}: {
  name?: string;
  entries: ChildStorage["growth"];
  pending: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const { t, locale } = useLocale();
  const { signedIn, requestLogin } = useSupabase();
  const compared = growthComparison(entries);
  const weight = compared.weight;
  const height = compared.height;
  const head = compared.head;
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(getTodayDateStr);
  const [weightInput, setWeightInput] = useState("");
  const [heightInput, setHeightInput] = useState("");
  const [headInput, setHeadInput] = useState("");

  function openForm() {
    if (!signedIn) {
      requestLogin("/growth");
      return;
    }
    setDate(getTodayDateStr());
    setWeightInput("");
    setHeightInput("");
    setHeadInput("");
    setOpen(true);
  }

  const weightGrams = optionalNumber(weightInput);
  const lengthCm = optionalNumber(heightInput);
  const headCm = optionalNumber(headInput);
  const weightKg = weightGrams !== undefined ? gramsToKg(weightGrams) : undefined;
  const canSave = Boolean(date && (weightKg || lengthCm || headCm));

  return (
    <section className="space-y-4 rounded-2xl glass-regular p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("child.measureTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {name ? t("child.measureHint", { name }) : t("child.measureHintPlain")}
          </p>
        </div>
        {pending || failed ? null : open ? (
          <Button type="button" variant="outline" className="shrink-0 rounded-full" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("child.measureUpdate")}
            className="shrink-0 gap-2 rounded-full md:w-auto md:px-3.5"
            onClick={openForm}
          >
            <Pencil className="size-4" aria-hidden />
            <span className="sr-only md:not-sr-only">{t("child.measureUpdate")}</span>
          </Button>
        )}
      </div>
      {failed ? (
        <LoadFailed onRetry={onRetry} />
      ) : pending ? (
        <div className="grid gap-3 sm:grid-cols-3" aria-busy="true">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : null}
      {pending || failed ? null : (
      <div className="grid gap-3 sm:grid-cols-3">
        <MeasureStat
          icon={Weight}
          iconClass="bg-lilac text-lilac-foreground"
          label={t("child.measureWeight")}
          value={weight ? `${formatGrams(kgToGrams(weight.value))} gr` : "—"}
          when={
            weight
              ? t("child.measureUpdated", { date: formatLogWhen(weight.date, "", locale) })
              : t("child.measureEmpty")
          }
          change={
            weight
              ? growthChange(
                  kgToGrams(weight.value),
                  weight.previous !== undefined ? kgToGrams(weight.previous) : undefined,
                  0,
                  "gr",
                )
              : null
          }
        />
        <MeasureStat
          icon={Ruler}
          iconClass="bg-baby-sky text-sky-foreground"
          label={t("child.measureHeight")}
          value={height ? `${height.value} cm` : "—"}
          when={
            height
              ? t("child.measureUpdated", { date: formatLogWhen(height.date, "", locale) })
              : t("child.measureEmpty")
          }
          change={
            height
              ? growthChange(height.value, height.previous, 1, "cm")
              : null
          }
        />
        <MeasureStat
          icon={Baby}
          iconClass="bg-amber-100 text-amber-700"
          label={t("child.measureHead")}
          value={head ? `${head.value} cm` : "—"}
          when={
            head
              ? t("child.measureUpdated", { date: formatLogWhen(head.date, "", locale) })
              : t("child.measureEmpty")
          }
          change={
            head
              ? growthChange(head.value, head.previous, 1, "cm")
              : null
          }
        />
      </div>
      )}
      {open && !pending && !failed ? (
        <LogForm
          title={t("child.measureUpdate")}
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSave) return;
            void commitSave(
              "growth",
              () =>
                saveMergedGrowth(entries, {
                  date,
                  ...(weightKg !== undefined ? { weightKg } : {}),
                  ...(lengthCm !== undefined ? { lengthCm } : {}),
                  ...(headCm !== undefined ? { headCm } : {}),
                }),
              "save",
              undefined,
              "growth",
            ).then((ok) => {
              if (ok) setOpen(false);
            });
          }}
        >
          <div className="min-w-0 space-y-2">
            <Label>{t("child.date")}</Label>
            <DatePicker
              value={date}
              onChange={setDate}
              placeholder={t("common.selectDate")}
              clearAriaLabel={t("common.clearDate")}
              toDate={new Date()}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NumberField
              id="home-weight"
              label={t("growth.weight")}
              value={weightInput}
              onChange={setWeightInput}
              step="1"
              unit="gr"
              placeholder={t("growth.weightPlaceholder")}
            />
            <NumberField
              id="home-length"
              label={t("growth.length")}
              value={heightInput}
              onChange={setHeightInput}
              step="0.1"
              unit="cm"
              placeholder={t("growth.lengthPlaceholder")}
            />
            <NumberField
              id="home-head"
              label={t("growth.head")}
              value={headInput}
              onChange={setHeadInput}
              step="0.1"
              unit="cm"
              placeholder={t("growth.headPlaceholder")}
            />
          </div>
          <SubmitButton label={t("child.measureSave")} disabled={!canSave} />
        </LogForm>
      ) : null}
    </section>
  );
}

function MeasureStat({
  icon: Icon,
  iconClass,
  label,
  value,
  when,
  change,
}: {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  value: string;
  when: string;
  change?: { text: string; tone: "up" | "down" | "same" } | null;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/40 px-3 py-3">
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", iconClass)}>
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-bold tabular-nums">{value}</p>
        {change ? (
          <p
            className={cn(
              "text-xs font-semibold tabular-nums",
              change.tone === "up" && "text-emerald-600",
              change.tone === "down" && "text-destructive",
              change.tone === "same" && "text-muted-foreground",
            )}
          >
            {change.text}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">{when}</p>
      </div>
    </div>
  );
}

function activityNotes(items: Array<LastLogStatus | null | undefined>): LastLogStatus[] {
  return items.filter((item): item is LastLogStatus => Boolean(item));
}

function TodayActivity({
  totals,
  feeds,
  pumps,
  diapers,
  sleeps,
}: {
  totals: ReturnType<typeof todayTotals>;
  feeds: FeedEntry[];
  pumps: PumpEntry[];
  diapers: DiaperEntry[];
  sleeps: SleepEntry[];
}) {
  const { t, locale } = useLocale();
  const feedLast = feedLastStatus(feeds, t, locale);
  const pumpLast = pumpLastStatus(pumps, t, locale);
  const diaperLast = diaperLastStatuses(diapers, t, locale);
  const sleepActive = sleepActiveStatus(sleeps, t, locale);
  const now = useNow();
  const sleepOngoing = ongoingSleepMinutesOn(sleeps, format(now, "yyyy-MM-dd"), now);
  const cards: {
    href: string;
    kind: QuickKind;
    label: string;
    value: string;
    detail?: string;
    notes?: LastLogStatus[];
    tint: string;
  }[] = [
    {
      href: "/feed",
      kind: "feed",
      label: t("child.tagFeed"),
      value:
        totals.feedCount === 1
          ? t("child.feedsCountOne")
          : t("child.feedsCount", { count: totals.feedCount }),
      detail: t("child.mlTotal", { ml: totals.ml }),
      notes: activityNotes([feedLast]),
      tint: "bg-muted/40",
    },
    {
      href: "/diapers",
      kind: "diaper",
      label: t("child.tagDiaper"),
      value: t("child.peePoop", { pee: totals.pee, poop: totals.poop }),
      notes: activityNotes([diaperLast?.change, diaperLast?.poop]),
      tint: "bg-amber-50",
    },
    {
      href: "/pump",
      kind: "pump",
      label: t("child.tagPump"),
      value:
        totals.pumpCount === 1
          ? t("child.pumpsCountOne")
          : t("child.pumpsCount", { count: totals.pumpCount }),
      detail: t("child.mlTotal", { ml: totals.pumpMl }),
      notes: activityNotes([pumpLast]),
      tint: "bg-violet-50",
    },
    {
      href: "/sleep",
      kind: "sleep",
      label: t("child.tagSleep"),
      value: formatDuration(totals.sleepMin, t),
      detail: sleepOngoing > 0 ? t("sleep.ongoingExtra", { duration: formatDuration(sleepOngoing, t) }) : undefined,
      notes: activityNotes([sleepActive]),
      tint: "bg-sky-50",
    },
  ];

  return (
    <section className="space-y-4 rounded-2xl glass-regular p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("child.activityTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("child.activityHint")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-sm font-semibold">
          {totals.logCount === 1
            ? t("child.activityCountOne")
            : t("child.activityCount", { count: totals.logCount })}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = LOG_ICONS[card.kind];
          return (
            <FeatureLink
              key={card.href}
              href={card.href}
              className={cn(
                "flex items-start gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-muted/60",
                card.tint,
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full",
                  LOG_TONE[card.kind],
                )}
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted-foreground">{card.label}</span>
                <span className="block text-base font-bold">{card.value}</span>
                {card.detail ? (
                  <span className="block text-xs text-muted-foreground">{card.detail}</span>
                ) : null}
                {card.notes?.map((note) => (
                  <span key={`${note.label}-${note.time}`} className="mt-1 block space-y-0.5 text-xs leading-snug text-lilac-foreground">
                    {note.label === t("child.lastLine") ? null : (
                      <span className="block text-lilac-foreground/70">{note.label}</span>
                    )}
                    <span className="block font-semibold">{note.time}</span>
                    {note.ago ? <span className="block font-medium">{note.ago}</span> : null}
                    {note.details.length > 0 ? (
                      <span className="block text-lilac-foreground/75">{note.details.join(" · ")}</span>
                    ) : null}
                  </span>
                ))}
              </span>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
            </FeatureLink>
          );
        })}
      </div>
    </section>
  );
}
