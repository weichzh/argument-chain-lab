import Std

namespace Reference

def hasDirection (endorsements agreeing opposing : Nat) : Bool :=
  endorsements == 1 && agreeing >= 2 && opposing < 2

def supportsClaim (sameDirection endorsed corroborated withdrawn : Bool) : Bool :=
  sameDirection && endorsed && corroborated && !withdrawn

def admitsReference (supported distinguished excluded rejected : Bool) : Bool :=
  supported && distinguished && !excluded && !rejected

def allowsOverall (tradition : Bool) (topics domains : Nat) (settled counterexample sparse challenged : Bool) : Bool :=
  tradition && topics >= 3 && domains >= 2 && settled && !counterexample && !sparse && !challenged

def retainsOverall (settled withheld limited : Bool) : Bool :=
  settled && !withheld && !limited

theorem direction_requirements (yes agree oppose : Nat) :
    hasDirection yes agree oppose = true ↔ yes = 1 ∧ agree ≥ 2 ∧ oppose < 2 := by
  simp [hasDirection, and_assoc]

theorem opposite_directions_impossible (a b : Nat) :
    ¬ (hasDirection 1 a b = true ∧ hasDirection 1 b a = true) := by
  simp only [direction_requirements]
  omega

theorem supported_iff (d e c w : Bool) :
    supportsClaim d e c w = true ↔ d = true ∧ e = true ∧ c = true ∧ w = false := by
  simp [supportsClaim, and_assoc]

theorem admission_iff (s d x r : Bool) :
    admitsReference s d x r = true ↔ s = true ∧ d = true ∧ x = false ∧ r = false := by
  simp [admitsReference, and_assoc]

def directSupport (yes no oppositeYes oppositeNo : Nat) : Bool :=
  yes > 0 && oppositeYes == 0 && yes + oppositeNo ≥ 2 && no < 2

theorem direct_support_iff (y n z m : Nat) :
    directSupport y n z m = true ↔ y > 0 ∧ z = 0 ∧ y + m ≥ 2 ∧ n < 2 := by
  simp [directSupport, and_assoc]

theorem direct_support_matches_summary (y n z m : Nat) (withdrawn : Bool) :
    supportsClaim (hasDirection ((if y = 0 then 0 else 1) + (if z = 0 then 0 else 1))
      (y + m) (n + z)) (y > 0) (y + m ≥ 2) withdrawn = (directSupport y n z m && !withdrawn) := by
  by_cases hy : y = 0 <;> by_cases hz : z = 0 <;>
    simp [supportsClaim, hasDirection, directSupport, hy, hz, Nat.pos_of_ne_zero]
  by_cases h : 2 ≤ y + m <;> simp [h]

theorem opposing_claims_exclusive (y n z m : Nat) :
    ¬ (directSupport y n z m = true ∧ directSupport z m y n = true) := by
  simp only [direct_support_iff]
  omega

structure Responses where
  aYes : Nat
  aNo : Nat
  bYes : Nat
  bNo : Nat

inductive Side where
  | a | b
  deriving DecidableEq

def evidenceFor (v : Responses) : Side → Bool
  | .a => directSupport v.aYes v.aNo v.bYes v.bNo
  | .b => directSupport v.bYes v.bNo v.aYes v.aNo

theorem shared_core_agrees {α : Type} {left right : List (α × Side)} {topic : α} {x y : Side}
    (answers : α → Responses) (l : (topic, x) ∈ left) (r : (topic, y) ∈ right)
    {d₁ e₁ r₁ d₂ e₂ r₂ : Bool}
    (h₁ : admitsReference (left.all fun p => evidenceFor (answers p.1) p.2) d₁ e₁ r₁ = true)
    (h₂ : admitsReference (right.all fun p => evidenceFor (answers p.1) p.2) d₂ e₂ r₂ = true) : x = y := by
  have a := List.all_eq_true.mp (admission_iff .. |>.mp h₁).1 (topic, x) l
  have b := List.all_eq_true.mp (admission_iff .. |>.mp h₂).1 (topic, y) r
  cases x <;> cases y <;> first | rfl | exact False.elim (opposing_claims_exclusive _ _ _ _ ⟨a, b⟩)

theorem withdrawn_cannot_qualify (d e c test exclude reject : Bool) :
    admitsReference (supportsClaim d e c true) test exclude reject = false := by
  simp [admitsReference, supportsClaim]

theorem overall_iff (t : Bool) (n m : Nat) (d c s h : Bool) :
    allowsOverall t n m d c s h = true ↔
    t = true ∧ n ≥ 3 ∧ m ≥ 2 ∧ d = true ∧ c = false ∧ s = false ∧ h = false := by
  simp [allowsOverall, and_assoc]

theorem local_cannot_be_overall (t : Bool) (n : Nat) (d c s h : Bool) :
    allowsOverall t n 1 d c s h = false := by
  simp [allowsOverall]

theorem missing_core_cannot_qualify {α : Type} {core : List α} {supported : α → Bool} {x : α}
    (hx : x ∈ core) (missing : supported x = false) (d e r : Bool) :
    admitsReference (core.all supported) d e r = false := by
  have blocked : core.all supported = false := by
    cases result : core.all supported with
    | false => rfl
    | true =>
      have needed := List.all_eq_true.mp result x hx
      simp [missing] at needed
  simp [admitsReference, blocked]

theorem retention_iff (s w l : Bool) :
    retainsOverall s w l = true ↔ s = true ∧ w = false ∧ l = false := by
  simp [retainsOverall, and_assoc]

structure Candidate where
  id : Nat
  core : List Nat
  deriving DecidableEq

def includesAll (xs ys : List Nat) : Bool :=
  ys.all fun k => xs.contains k

def dominates (basis : Candidate → List Nat) (xs : List Candidate) (x : Candidate) : Bool :=
  xs.all fun y => includesAll (basis x) (basis y)

def maximal (xs : List Candidate) (x : Candidate) : Bool :=
  !xs.any fun y => includesAll y.core x.core && !(includesAll x.core y.core)

def maximalCores (xs : List Candidate) : List Candidate :=
  xs.filter (maximal xs)

def only {α : Type} : List α → Option α
  | [x] => some x
  | _ => none

def coverBy (basis : Candidate → List Nat) (xs : List Candidate) : Option Candidate :=
  only (xs.filter (dominates basis xs))

abbrev uniqueCover := coverBy Candidate.core

def narrow (xs : List Candidate) (q : Candidate → Bool) : List Candidate :=
  let filtered := xs.filter q
  if filtered.isEmpty then xs else filtered

def prefer (xs : List Candidate) (qs : List (Candidate → Bool)) : List Candidate :=
  qs.foldl narrow xs

def extend (supports : Candidate → List Nat) (x : Candidate) : List Nat :=
  x.core ++ supports x

def selectField (xs : List Candidate) (qs : List (Candidate → Bool)) (supports : Candidate → List Nat) : Option Candidate :=
  let finalists := prefer (maximalCores xs) qs
  match uniqueCover finalists with
  | some x => some x
  | none => coverBy (extend supports) finalists

def selectOverall (xs : List Candidate) (eligible retained : Candidate → Bool) : Option Candidate := do
  let x ← uniqueCover (xs.filter eligible)
  if retained x then some x else none

theorem only_iff {α : Type} (xs : List α) (x : α) :
    only xs = some x ↔ xs = [x] := by
  cases xs with
  | nil => simp [only]
  | cons a rest => cases rest <;> simp [only]

theorem dominates_iff (basis : Candidate → List Nat) (xs : List Candidate) (x : Candidate) :
    dominates basis xs x = true ↔ ∀ y ∈ xs, ∀ k ∈ basis y, k ∈ basis x := by
  simp [dominates, includesAll, List.all_eq_true]

theorem covers_all {basis : Candidate → List Nat} {xs : List Candidate} {x : Candidate} (h : coverBy basis xs = some x) :
    x ∈ xs ∧ ∀ y ∈ xs, ∀ k ∈ basis y, k ∈ basis x := by
  have single := (only_iff _ _).mp h
  have mem : x ∈ xs.filter (dominates basis xs) := by simp [single]
  exact ⟨(List.mem_filter.mp mem).1, (dominates_iff _ _ _).mp (List.mem_filter.mp mem).2⟩

theorem no_arbitrary_tie {basis : Candidate → List Nat} {xs : List Candidate} {x y : Candidate}
    (hx : x ∈ xs) (hy : y ∈ xs) (different : x ≠ y)
    (first : dominates basis xs x = true) (second : dominates basis xs y = true) :
    coverBy basis xs = none := by
  cases h : coverBy basis xs with
  | none => rfl
  | some z =>
    have single := (only_iff _ _).mp h
    have a : x ∈ xs.filter (dominates basis xs) := List.mem_filter.mpr ⟨hx, first⟩
    have b : y ∈ xs.filter (dominates basis xs) := List.mem_filter.mpr ⟨hy, second⟩
    simp only [single, List.mem_singleton] at a b
    exact (different (a.trans b.symm)).elim

theorem perm_invariant (basis : Candidate → List Nat) {xs ys : List Candidate} (p : xs.Perm ys) :
    coverBy basis xs = coverBy basis ys := by
  have same : dominates basis xs = dominates basis ys := by
    funext x
    apply Bool.eq_iff_iff.mpr
    simp only [dominates_iff, p.mem_iff]
  have perm : (xs.filter (dominates basis xs)).Perm (ys.filter (dominates basis ys)) := by
    rw [same]
    exact p.filter _
  cases first : coverBy basis xs with
  | some x =>
    have single := (only_iff _ _).mp first
    rw [single] at perm
    exact ((only_iff _ _).mpr perm.symm.eq_singleton).symm
  | none =>
    cases second : coverBy basis ys with
    | none => rfl
    | some y =>
      have single := (only_iff _ _).mp second
      rw [single] at perm
      have success : coverBy basis xs = some y := (only_iff _ _).mpr perm.eq_singleton
      simp [first] at success

theorem maximal_iff (xs : List Candidate) (x : Candidate) :
    maximal xs x = true ↔ ∀ y ∈ xs, includesAll y.core x.core = true → includesAll x.core y.core = true := by
  simp [maximal]

theorem maximal_perm {xs ys : List Candidate} (p : xs.Perm ys) :
    (maximalCores xs).Perm (maximalCores ys) := by
  have same : maximal xs = maximal ys := by
    funext x
    apply Bool.eq_iff_iff.mpr
    simp only [maximal_iff, p.mem_iff]
  unfold maximalCores
  rw [same]
  exact p.filter _

theorem prefer_perm {xs ys : List Candidate} (p : xs.Perm ys) (qs : List (Candidate → Bool)) :
    (prefer xs qs).Perm (prefer ys qs) := by
  induction qs generalizing xs ys with
  | nil => exact p
  | cons q qs ih =>
    apply ih (xs := narrow xs q) (ys := narrow ys q)
    have filtered := p.filter q
    simp only [narrow, filtered.isEmpty_eq]
    split
    · exact p
    · exact filtered

theorem prefer_keeps_source {xs : List Candidate} {x : Candidate} {qs : List (Candidate → Bool)}
    (h : x ∈ prefer xs qs) : x ∈ xs := by
  induction qs generalizing xs with
  | nil => exact h
  | cons q qs ih =>
    have source := ih (xs := narrow xs q) h
    simp only [narrow] at source
    split at source
    · exact source
    · exact (List.mem_filter.mp source).1

def selectSignal (xs : List Candidate) (supported priority confirmed aligned : Candidate → Bool) : Option Candidate :=
  (prefer (xs.filter supported) [priority, confirmed, aligned]).head?

theorem prefer_empty_iff (xs : List Candidate) (qs : List (Candidate → Bool)) :
    prefer xs qs = [] ↔ xs = [] := by
  induction qs generalizing xs with
  | nil => simp [prefer]
  | cons q qs ih =>
    change prefer (narrow xs q) qs = [] ↔ xs = []
    rw [ih]
    cases xs with
    | nil => simp [narrow]
    | cons x xs =>
      simp only [narrow]
      split
      · simp
      · rename_i nonempty
        simpa using nonempty

theorem signal_omitted_iff (xs : List Candidate) (s p c a : Candidate → Bool) :
    selectSignal xs s p c a = none ↔ ∀ x ∈ xs, s x = false := by
  simp [selectSignal, prefer_empty_iff, List.filter_eq_nil_iff]

theorem signal_has_source {xs : List Candidate} {s p c a : Candidate → Bool} {x : Candidate}
    (h : selectSignal xs s p c a = some x) : x ∈ xs ∧ s x = true := by
  exact List.mem_filter.mp (prefer_keeps_source (List.mem_of_mem_head? h))

theorem disjoint_signals {xs ys : List Candidate} {s p c a : Candidate → Bool} {x y : Candidate}
    (separate : ∀ z ∈ xs, z ∉ ys)
    (left : selectSignal xs s p c a = some x) (right : selectSignal ys s p c a = some y) : x ≠ y := by
  intro same
  subst x
  exact separate y (signal_has_source left).1 (signal_has_source right).1

theorem field_order_independent {xs ys : List Candidate} (p : xs.Perm ys)
    (qs : List (Candidate → Bool)) (supports : Candidate → List Nat) :
    selectField xs qs supports = selectField ys qs supports := by
  have perm := prefer_perm (maximal_perm p) qs
  unfold selectField
  simp only [perm_invariant Candidate.core perm, perm_invariant (extend supports) perm]

theorem field_has_source {xs : List Candidate} {qs : List (Candidate → Bool)}
    {supports : Candidate → List Nat} {x : Candidate} (h : selectField xs qs supports = some x) :
    x ∈ xs ∧ ∀ y ∈ xs, includesAll y.core x.core = true → includesAll x.core y.core = true := by
  have original : x ∈ maximalCores xs := by
    cases core : uniqueCover (prefer (maximalCores xs) qs) with
    | some y =>
      have eq : y = x := by simpa [selectField, core] using h
      subst y
      exact prefer_keeps_source (covers_all core).1
    | none =>
      have extended : coverBy (extend supports) (prefer (maximalCores xs) qs) = some x := by
        simpa [selectField, core] using h
      exact prefer_keeps_source (covers_all extended).1
  obtain ⟨mem, ok⟩ := List.mem_filter.mp original
  exact ⟨mem, (maximal_iff _ _).mp ok⟩

theorem selection_order_independent {xs ys : List Candidate} (p : xs.Perm ys)
    (eligible retained : Candidate → Bool) :
    selectOverall xs eligible retained = selectOverall ys eligible retained := by
  unfold selectOverall uniqueCover
  rw [perm_invariant Candidate.core (p.filter eligible)]

theorem selected_has_evidence {xs : List Candidate} {x : Candidate} {eligible retained : Candidate → Bool}
    (h : selectOverall xs eligible retained = some x) :
    x ∈ xs ∧ eligible x = true ∧ retained x = true ∧
    ∀ y ∈ xs, eligible y = true → ∀ k ∈ y.core, k ∈ x.core := by
  cases first : uniqueCover (xs.filter eligible) with
  | none => simp [selectOverall, first] at h
  | some y =>
    cases last : retained y with
    | false => simp [selectOverall, first, last] at h
    | true =>
      have eq : y = x := by simpa [selectOverall, first, last] using h
      subst y
      obtain ⟨mem, covers⟩ := covers_all first
      obtain ⟨source, ok⟩ := List.mem_filter.mp mem
      exact ⟨source, ok, last, fun z hz ez => covers z (List.mem_filter.mpr ⟨hz, ez⟩)⟩

theorem no_fallback_after_limit {xs : List Candidate} {x : Candidate} {eligible retained : Candidate → Bool}
    (h : uniqueCover (xs.filter eligible) = some x) (limited : retained x = false) :
    selectOverall xs eligible retained = none := by
  simp [selectOverall, h, limited]

theorem retention_cannot_change_identity {xs : List Candidate} {x y : Candidate}
    {eligible before afterChange : Candidate → Bool}
    (first : selectOverall xs eligible before = some x)
    (last : selectOverall xs eligible afterChange = some y) : x = y := by
  cases unique : uniqueCover (xs.filter eligible) with
  | none => simp [selectOverall, unique] at first
  | some z =>
    cases h₁ : before z <;> cases h₂ : afterChange z <;>
      simp [selectOverall, unique, h₁, h₂] at first last
    exact first.symm.trans last

inductive Scope where
  | overall | field | none
  deriving DecidableEq

def shareScope (selected overall available : Bool) : Scope :=
  if !selected && overall then .overall else if available then .field else .none

theorem public_overall_iff (s o a : Bool) :
    shareScope s o a = .overall ↔ s = false ∧ o = true := by
  cases s <;> cases o <;> cases a <;> decide

theorem selected_field_only (o : Bool) : shareScope true o true = .field := by
  cases o <;> decide

theorem no_unrelated_fallback (o : Bool) : shareScope true o false = .none := by
  cases o <;> decide

structure Excerpt where
  name : String
  agreement : String

structure Card where
  headline : String
  agreement : String

def shareSummary (scope : Scope) (title : String) (overall field : Excerpt) : Card :=
  match scope with
  | .overall => ⟨overall.name, overall.agreement⟩
  | .field => ⟨title ++ " · " ++ field.name, field.agreement⟩
  | .none => ⟨"还没有明确的流派", ""⟩

theorem local_reference_stays_scoped (selected : Bool) (title : String) (overall field : Excerpt) :
    shareSummary (shareScope selected false true) title overall field =
    ⟨title ++ " · " ++ field.name, field.agreement⟩ := by
  cases selected <;> rfl

end Reference

open Reference

def output (label : String) (size : Nat) (test : Nat → String) : IO Unit :=
  IO.println (label ++ " " ++ String.join ((List.range size).map test))

def checkBits (name : String) (n : Nat) (f : (Nat → Bool) → Bool) : IO Unit :=
  output name (2 ^ n) fun i => if f (Nat.testBit i) then "1" else "0"

def candidates (count width stride i : Nat) : List Candidate :=
  (List.range count).map fun id =>
    ⟨id, (List.range width).filter fun k => i.testBit (stride * id + k)⟩

def chosen : Option Candidate → String
  | none => "-"
  | some x => toString x.id

def main (args : List String) : IO Unit := do
  let base := 1 + ((args.head? >>= String.toNat?).getD 9)
  output "answers" (base ^ 4) fun i =>
    let v : Responses := ⟨i % base, i / base % base, i / base ^ 2 % base, i / base ^ 3⟩
    if evidenceFor v .a then "a" else if evidenceFor v .b then "b" else "-"
  output "direction" (3 * base ^ 2) fun i =>
    if hasDirection (i / base ^ 2) (i / base % base) (i % base) then "1" else "0"
  checkBits "claim" 4 fun b => supportsClaim (b 0) (b 1) (b 2) (b 3)
  checkBits "admission" 4 fun b => admitsReference (b 0) (b 1) (b 2) (b 3)
  output "overall" (85 * 7 * 32) fun i =>
    if allowsOverall (i.testBit 0) (i / 224) (i / 32 % 7) (i.testBit 1) (i.testBit 2)
        (i.testBit 3) (i.testBit 4) then "1" else "0"
  checkBits "retention" 3 fun b => retainsOverall (b 0) (b 1) (b 2)
  for n in List.range 5 do
    output ("cover" ++ toString n) (8 ^ n) fun i => chosen (uniqueCover (candidates n 3 3 i))
  output "preference" (8 ^ 4) fun i =>
    let qs := (List.range 3).map fun n (x : Candidate) => i.testBit (3 * x.id + n)
    let result := prefer (candidates 4 0 0 i) qs
    String.join ((List.range 4).map fun k => if result.any (·.id == k) then "1" else "0")
  output "field" (32 ^ 3) fun i =>
    let extra := fun (x : Candidate) => (List.range 2).filter fun k => i.testBit (5 * x.id + 2 + k)
    chosen (selectField (candidates 3 2 5 i) [fun x => i.testBit (5 * x.id + 4)] extra)
  output "signal" (16 ^ 3) fun i =>
    let flag := fun n (x : Candidate) => i.testBit (4 * x.id + n)
    chosen (selectSignal (candidates 3 0 0 i) (flag 0) (flag 1) (flag 2) (flag 3))
  output "reference" (16 ^ 3) fun i =>
    chosen (uniqueCover ((candidates 3 2 4 i).filter fun x => i.testBit (4 * x.id + 2)))
  output "selection" (16 ^ 3) fun i =>
    chosen (selectOverall (candidates 3 2 4 i) (fun x => i.testBit (4 * x.id + 2)) (fun x => i.testBit (4 * x.id + 3)))
  for i in List.range 8 do
    let scope := shareScope (i.testBit 0) (i.testBit 1) (i.testBit 2)
    let card := shareSummary scope "领域" ⟨"总参照", "跨领域依据"⟩ ⟨"局部参照", "领域依据"⟩
    IO.println ("share" ++ toString i ++ " " ++ card.headline ++ "|" ++ card.agreement)
