import Std

namespace Survey

inductive LocalChoice where
  | unclear
  | chose (side : Bool)
  | other
  deriving DecidableEq

def directResult (initial : Option Bool) (localChoice : LocalChoice) (disputed noted : Bool) :
    Option Bool × Option Bool :=
  match initial with
  | none => (none, none)
  | some side =>
    if disputed then (none, none) else
      match localChoice with
      | .unclear => (some side, none)
      | .other => (none, none)
      | .chose localSide =>
        if localSide = side then (some side, if noted then none else some side)
        else (none, none)

theorem unsure_stays_unassigned (localChoice : LocalChoice) (disputed noted : Bool) :
    directResult none localChoice disputed noted = (none, none) := by
  rfl

theorem local_choice_never_reverses (initial : Option Bool) (localChoice : LocalChoice)
    (disputed noted side : Bool) (shown : (directResult initial localChoice disputed noted).1 = some side) :
    initial = some side := by
  cases initial <;> cases disputed <;> cases localChoice <;> simp [directResult] at shown ⊢
  · exact shown
  split at shown <;> simp_all

theorem reference_requires_confirmation (initial : Option Bool) (localChoice : LocalChoice)
    (disputed noted side : Bool) :
    (directResult initial localChoice disputed noted).2 = some side ↔
      initial = some side ∧ localChoice = .chose side ∧ disputed = false ∧ noted = false := by
  cases initial <;> cases disputed <;> cases noted <;> cases localChoice <;> simp [directResult]
  all_goals split <;> grind

structure Stage where
  id : Nat
  progress : Nat
  deriving DecidableEq

def earlier (stage : Stage) (best : Option Stage) : Option Stage :=
  if stage.progress < 4 then
    match best with
    | none => some stage
    | some other => if stage.progress ≤ other.progress then some stage else best
  else best

def pending (stages : List Stage) : Option Stage :=
  stages.foldr earlier none

def complete (stages : List Stage) : Prop :=
  ∀ stage ∈ stages, stage.progress = 4

def bounded (stages : List Stage) : Prop :=
  ∀ stage ∈ stages, stage.progress ≤ 4

theorem no_pending (stages : List Stage) :
    pending stages = none ↔ ∀ x ∈ stages, 4 ≤ x.progress := by
  induction stages with
  | nil => simp [pending]
  | cons x xs ih =>
    change earlier x (pending xs) = none ↔ _
    rw [List.forall_mem_cons, ← ih]
    by_cases ready : 4 ≤ x.progress
    · simp [earlier, ready, Nat.not_lt.mpr ready]
    have less : x.progress < 4 := by omega
    cases pending xs <;> simp [earlier, less, ready] <;> split <;> simp

theorem no_pending_iff {stages : List Stage} (limit : bounded stages) :
    pending stages = none ↔ complete stages := by
  rw [no_pending]
  exact ⟨fun h x hx => Nat.le_antisymm (limit x hx) (h x hx), fun h x hx => Nat.le_of_eq (h x hx).symm⟩

theorem pending_selects_least {stages : List Stage} {chosen : Stage} (h : pending stages = some chosen) :
    chosen ∈ stages ∧ chosen.progress < 4 ∧ ∀ x ∈ stages, chosen.progress ≤ x.progress := by
  induction stages generalizing chosen with
  | nil => simp [pending] at h
  | cons x xs ih =>
    change earlier x (pending xs) = some chosen at h
    cases rest : pending xs with
    | none =>
      rw [rest] at h
      have lower := (no_pending xs).mp rest
      by_cases hx : x.progress < 4
      · simp [earlier, hx] at h
        subst chosen
        exact ⟨List.mem_cons_self, hx, List.forall_mem_cons.mpr ⟨Nat.le_refl _, fun y hy => Nat.le_trans (Nat.le_of_lt hx) (lower y hy)⟩⟩
      simp [earlier, hx] at h
    | some best =>
      obtain ⟨mem, lt, least⟩ := ih rest
      rw [rest] at h
      by_cases hx : x.progress ≤ best.progress
      · have lt' := Nat.lt_of_le_of_lt hx lt
        simp [earlier, lt', hx] at h
        subst chosen
        exact ⟨List.mem_cons_self, lt', List.forall_mem_cons.mpr ⟨Nat.le_refl _, fun y hy => Nat.le_trans hx (least y hy)⟩⟩
      have unchanged : earlier x (some best) = some best := by simp [earlier, hx]
      rw [unchanged] at h
      cases h
      exact ⟨List.mem_cons_of_mem x mem, lt, List.forall_mem_cons.mpr ⟨by omega, least⟩⟩

def progress (stages : List Stage) : Nat :=
  (stages.map Stage.progress).sum

theorem progress_limit {stages : List Stage} (limit : bounded stages) :
    progress stages ≤ stages.length * 4 ∧ (progress stages = stages.length * 4 ↔ complete stages) := by
  induction stages with
  | nil => simp [progress, complete]
  | cons x xs ih =>
    obtain ⟨hx, rest⟩ : x.progress ≤ 4 ∧ bounded xs := by simpa [bounded] using limit
    obtain ⟨upper, done⟩ := ih rest
    have step : progress (x :: xs) = x.progress + progress xs := by simp [progress]
    have allDone : complete (x :: xs) ↔ x.progress = 4 ∧ complete xs := by simp [complete]
    rw [step, allDone, ← done, List.length_cons]
    omega

theorem completion_matches_display {stages : List Stage} (limit : bounded stages) :
    pending stages = none ↔ progress stages = stages.length * 4 :=
  (no_pending_iff limit).trans (progress_limit limit).2.symm

inductive FollowUp where
  | done
  | single (slot : Nat)
  | paired (slot other : Nat)

def followUp (firstA authority : Bool) (left right : Nat) : FollowUp :=
  let positive := (left == 1) == firstA
  if left == 3 && right == 3 then .done
  else if left == 3 then .single (if firstA then 4 else 5)
  else if right == 3 then .single (if firstA then 5 else 4)
  else if left == right then
    if positive then .paired 2 3 else .paired 3 2
  else if authority && !positive then .single 3
  else .done

def required (answers : Nat → Nat) : FollowUp → List Nat
  | .done => [0, 1]
  | .single i => [0, 1, i]
  | .paired i j =>
    if (answers i == 1 || answers i == 2) && answers i != answers 0
    then [0, 1, i, j] else [0, 1, i]

def waiting (answers : Nat → Nat) (plan : FollowUp) : Option Nat :=
  (required answers plan).find? fun slot => answers slot == 0

def stageFor (id : Nat) (answers : Nat → Nat) (plan : FollowUp) : Stage :=
  let step := (required answers plan).findIdx fun slot => answers slot == 0
  ⟨id, if step < (required answers plan).length then step else 4⟩

theorem two_to_four (answers : Nat → Nat) (plan : FollowUp) :
    2 ≤ (required answers plan).length ∧ (required answers plan).length ≤ 4 := by
  cases plan <;> simp [required] <;> split <;> simp

theorem stage_bounded (id : Nat) (answers : Nat → Nat) (plan : FollowUp) :
    (stageFor id answers plan).progress ≤ 4 := by
  have cap := (two_to_four answers plan).2
  simp only [stageFor]
  split <;> omega

theorem completion_requires_answers (id : Nat) (answers : Nat → Nat) (plan : FollowUp) :
    (stageFor id answers plan).progress = 4 ↔ ∀ i ∈ required answers plan, answers i ≠ 0 := by
  have cap := (two_to_four answers plan).2
  simp only [stageFor]
  have eq (n m : Nat) (h : m ≤ 4) : (if n < m then n else 4) = 4 ↔ ¬ n < m := by
    split <;> omega
  rw [eq _ _ cap]
  simp [List.findIdx_lt_length]

theorem every_topic_covered {stages : List Stage} {id : Nat} {answers : Nat → Nat} {plan : FollowUp}
    (member : stageFor id answers plan ∈ stages) (done : pending stages = none) :
    answers 0 ≠ 0 ∧ answers 1 ≠ 0 ∧ ∀ i ∈ required answers plan, answers i ≠ 0 := by
  have complete := Nat.le_antisymm (stage_bounded id answers plan) ((no_pending stages).mp done _ member)
  have allDone := (completion_requires_answers id answers plan).mp complete
  exact ⟨allDone 0 (by cases plan <;> simp [required] <;> split <;> simp),
    allDone 1 (by cases plan <;> simp [required] <;> split <;> simp), allDone⟩

inductive Relation where
  | none
  | difference
  | parallel
  deriving DecidableEq

def relation (directional opposed sameContext : Bool) : Relation :=
  if directional && opposed then
    if sameContext then .difference else .parallel
  else .none

theorem comparison_iff (a b c : Bool) :
    relation a b c = .difference ↔ a = true ∧ b = true ∧ c = true := by
  cases a <;> cases b <;> cases c <;> decide

theorem separate_contexts (a b : Bool) :
    relation a b false ≠ .difference := by
  simp [comparison_iff]

theorem details_stay_separate (opposed sameContext : Bool) :
    relation false opposed sameContext = .none := by
  simp [relation]

def comparable (sameTopic leftDetail rightDetail sameContext : Bool) : Bool :=
  sameTopic && !leftDetail && !rightDetail && sameContext

theorem transfer_requires_context (t a b c : Bool) :
    comparable t a b c = true ↔ t = true ∧ a = false ∧ b = false ∧ c = true := by
  simp [comparable, and_assoc]

theorem transfer_symmetric (t a b c : Bool) :
    comparable t a b c = comparable t b a c := by
  cases t <;> cases a <;> cases b <;> cases c <;> decide

theorem detail_does_not_change_summary {α β : Type} (substantive : α → Bool)
    (summary : List α → β) (before after : List α) (row : α) (detail : substantive row = false) :
    summary ((before ++ row :: after).filter substantive) =
    summary ((before ++ after).filter substantive) := by
  simp [detail]

def pressureSources {α : Type} (substantive : α → Bool) (rows : List α) : List α :=
  let chosen := rows.filter substantive
  if chosen.isEmpty then rows else chosen

theorem pressure_uses_original {α : Type} {substantive : α → Bool} {rows : List α} {row : α}
    (mem : row ∈ pressureSources substantive rows) : row ∈ rows := by
  simp only [pressureSources] at mem
  split at mem
  · exact mem
  · exact (List.mem_filter.mp mem).1

theorem pressure_prefers_substantive {α : Type} {substantive : α → Bool} {rows : List α} {row : α}
    (mem : row ∈ rows) (selected : substantive row = true) :
    pressureSources substantive rows = rows.filter substantive := by
  have used := List.mem_filter.mpr ⟨mem, selected⟩
  have present : rows.filter substantive ≠ [] := by
    intro h
    simp [h] at used
  simp [pressureSources, present]

theorem pressure_refs_replay {α : Type} {substantive : α → Bool} {rows refs : List α}
    (saved : ∀ row ∈ refs, row ∈ pressureSources substantive rows) :
    pressureSources substantive refs = refs := by
  by_cases empty : rows.filter substantive = []
  · have none : refs.filter substantive = [] := by
      apply List.filter_eq_nil_iff.mpr
      intro row mem
      exact List.filter_eq_nil_iff.mp empty row (pressure_uses_original (saved row mem))
    simp [pressureSources, none]
  · have all : refs.filter substantive = refs := by
      apply List.filter_eq_self.mpr
      intro row mem
      have prior := saved row mem
      simp [pressureSources, empty] at prior
      exact prior.2
    simp [pressureSources, all]

end Survey

open Survey

def main (args : List String) : IO Unit := do
  let code := fun (side : Option Bool) => match side with
    | none => "-"
    | some true => "a"
    | some false => "b"
  let examples : List LocalChoice := [.unclear, .chose true, .chose false, .other]
  let direct := [some true, some false, none].flatMap fun initial =>
    examples.flatMap fun localChoice =>
      (List.range 4).map fun n =>
        let result := directResult initial localChoice (n.testBit 0) (n.testBit 1)
        code result.1 ++ code result.2
  let topicCount := (args[1]? >>= String.toNat?).getD 1
  IO.println ("direct " ++ String.join (List.replicate topicCount (String.join direct)))
  for shape in [0, 1, 2] do
    let rows := (List.range (4 ^ 6)).map fun n =>
      let answer := fun i => n / (4 ^ i) % 4
      let plan := followUp (shape == 1) (shape == 2) (answer 0) (answer 1)
      let next := match waiting answer plan with | none => "-" | some i => toString i
      next ++ toString (stageFor 0 answer plan).progress
    IO.println ("sequence" ++ toString shape ++ " " ++ String.join rows)
  for width in List.range 6 do
    let rows := (List.range (5 ^ width)).map fun n =>
      let stages : List Stage := (List.range width).map fun id => ⟨id, n / (5 ^ id) % 5⟩
      let next := match pending stages with | none => "-" | some x => toString x.id
      next ++ "/" ++ toString (progress stages) ++ "/" ++ toString (width * 4) ++ ","
    IO.println ("opening" ++ toString width ++ " " ++ String.join rows)
  let pairs := (List.range 8).map fun n =>
    match relation (n.testBit 0) (n.testBit 1) (n.testBit 2) with
    | .none => "-"
    | .difference => "d"
    | .parallel => "p"
  IO.println ("relation " ++ String.join pairs)
  let links := (List.range 16).map fun n =>
    if comparable (n.testBit 0) (n.testBit 1) (n.testBit 2) (n.testBit 3) then "1" else "0"
  IO.println ("transfer " ++ String.join links)
  let maximum := (args.head? >>= String.toNat?).getD 9
  for width in List.range (maximum + 1) do
    let rows := List.range width
    let indices := fun (items : List Nat) => String.join (items.map toString)
    let masks := (List.range (2 ^ width)).map fun n =>
      let substantive := fun i => !(n.testBit i)
      indices (rows.filter substantive) ++ "/" ++ indices (pressureSources substantive rows) ++ ","
    IO.println ("sources" ++ toString width ++ " " ++ String.join masks)
