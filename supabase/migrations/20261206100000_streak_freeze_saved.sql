-- Record the day a streak freeze was spent, so the apps can tell the learner "your freeze saved your streak" once.
--
-- Nothing recorded a spend before: a freeze is spent inside the streak step of apply_lesson_completion (the TypeScript
-- computeStreakUpdate decides, the function writes its answer) and of submit_podcast_quiz, and both only leave the new
-- count behind. user_progress.freeze_saved_on is the learner's local day (the same day last_active_date holds) of the
-- most recent completion that SPENT a freeze. NULL: never spent one.
--
-- Written by a BEFORE UPDATE trigger on user_progress, so both spending paths (and any future one) are covered with no
-- change to their long bodies. The trigger states the spend rule exactly as the two writers apply it: the stored day
-- moved forward by two, the streak went up by one, the learner held a freeze, and the old row was already on local days
-- (the one-time UTC bridge also moves two days and spends nothing). The earned freeze of a 10th day is not a spend, and
-- gifts, purchases and referral rewards never move last_active_date, so none of them can set it.
--
-- user_progress keeps its table-level grants (SELECT for the owner through RLS); a new column adds no privilege.
--
-- Depends on 20261114100000_local_days.sql (day_basis, the spend rule).
-- Rollback: DROP TRIGGER user_progress_freeze_saved ON public.user_progress;
--           DROP FUNCTION public.user_progress_note_freeze_saved();
--           ALTER TABLE public.user_progress DROP COLUMN freeze_saved_on;

ALTER TABLE public.user_progress ADD COLUMN freeze_saved_on date;

CREATE FUNCTION public.user_progress_note_freeze_saved()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.last_active_date IS NOT NULL
     AND NEW.last_active_date IS NOT NULL
     AND OLD.day_basis = 'local'
     AND OLD.streak_freezes > 0
     AND NEW.last_active_date - OLD.last_active_date = 2
     AND NEW.streak = OLD.streak + 1 THEN
    NEW.freeze_saved_on := NEW.last_active_date;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.user_progress_note_freeze_saved() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER user_progress_freeze_saved
  BEFORE UPDATE ON public.user_progress
  FOR EACH ROW EXECUTE FUNCTION public.user_progress_note_freeze_saved();
