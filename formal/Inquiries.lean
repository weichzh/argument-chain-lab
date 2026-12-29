inductive Reply where
  | support | oppose | unsure | reject | skip | own
  deriving DecidableEq, Repr
open Reply

def known : Reply → Option Bool
  | support => some true
  | oppose => some false
  | _ => none

def fits (hyp : Option Bool) (r : Reply) : Bool :=
  match hyp, known r with
  | some x, some y => x == y
  | _, _ => true

theorem silenceIsNotOpposition (r : Reply) : fits none r = true := by
  cases r <;> rfl

theorem noVerdict (h : Option Bool) :
    fits h unsure = true ∧ fits h reject = true ∧ fits h skip = true := by
  cases h <;> simp [fits, known]

theorem differentPredictions (u v : Option Bool) :
    (¬ ∃ r : Bool, fits u (if r then support else oppose) ∧ fits v (if r then support else oppose)) ↔
    (u = some true ∧ v = some false ∨ u = some false ∧ v = some true) := by
  cases u with
  | none => cases v with
    | none => decide
    | some t => cases t <;> decide
  | some s => cases v with
    | none => cases s <;> decide
    | some t => cases s <;> cases t <;> decide

structure Pattern where
  a : Bool
  b : Bool
  c : Bool
  d : Bool
  deriving DecidableEq, Repr

def byContext (p : Pattern) := p.a == p.c && p.b == p.d
def byCondition (p : Pattern) := p.a == p.d && p.b == p.c

theorem mixedCannotIdentify (a b : Bool) (diff : a ≠ b) :
    ∃ u v : Pattern, u.a = a ∧ v.a = a ∧ u.b = b ∧ v.b = b ∧
      byContext u ∧ byCondition v ∧ u.c ≠ v.c ∧ u.d ≠ v.d := by
  exact ⟨⟨a,b,a,b⟩, ⟨a,b,b,a⟩, rfl, rfl, rfl, rfl, by simp [byContext], by simp [byCondition], diff, Ne.symm diff⟩

theorem threeLeaveTwo (a b c : Bool) (diff : a ≠ b) :
    (byContext ⟨a,b,c,!c⟩ ∨ byCondition ⟨a,b,c,!c⟩) ∧
    ¬byContext ⟨a,b,c,c⟩ ∧ ¬byCondition ⟨a,b,c,c⟩ := by
  cases a <;> cases b <;> cases c <;> first | contradiction | decide

inductive Conclusion where
  | context | condition | complex | pending
  deriving DecidableEq, Repr

def classify (a b c d : Reply) : Conclusion :=
  match known a, known b, known c, known d with
  | some x, some y, some z, some w =>
    if x == y then .pending
    else if x == z && y == w then .context
    else if y == z && x == w then .condition
    else .complex
  | _, _, _, _ => .pending

theorem noGuess (a b c d : Reply) :
    classify a b c d ≠ .pending →
    (known a).isSome ∧ (known b).isSome ∧ (known c).isSome ∧ (known d).isSome ∧ known a ≠ known b := by
  unfold classify
  split
  · rename_i x y z w ha hb hc hd
    rw [ha, hb, hc, hd]
    cases x <;> cases y <;> simp
  · simp

theorem equalOpeningCanHideDifferences (x : Bool) :
    byContext ⟨x, x, x, x⟩ ∧ byCondition ⟨x, x, x, x⟩ ∧
    ¬byContext ⟨x, x, !x, x⟩ ∧ ¬byCondition ⟨x, x, !x, x⟩ := by
  cases x <;> decide

theorem incompatiblePredictionsWhenChanged (p : Pattern) (different : p.a ≠ p.b) :
    ¬(byContext p ∧ byCondition p) := by
  intro both
  obtain ⟨h, g⟩ := both
  simp [byContext] at h
  simp [byCondition] at g
  exact different (h.1.trans g.2.symm)

def digit : Conclusion → String
  | .context => "x"
  | .condition => "y"
  | .complex => "z"
  | .pending => "-"

def mayExplain : List Reply → Bool
  | [a,b] => (known a).isSome && (known b).isSome
  | [a,b,c] => (known a).isSome && known a == known b && (known c).isSome
  | [a,b,c,d] => match classify a b c d with
    | .context | .condition => true
    | _ => false
  | _ => false

theorem noPairWithoutBoth (a b : Reply) :
    mayExplain [a,b] → (known a).isSome ∧ (known b).isSome := by
  simp [mayExplain]

theorem mixedNeedsBothControls (a b c : Reply) (different : known a ≠ known b) :
    mayExplain [a,b,c] = false := by
  simp [mayExplain, different]

theorem noGuessOnComplex (a b c d : Reply) (h : classify a b c d = .complex) :
    mayExplain [a,b,c,d] = false := by
  simp [mayExplain, h]

theorem allDecisionsRequired (a b c d : Reply) (h : mayExplain [a,b,c,d]) :
    (known a).isSome ∧ (known b).isSome ∧ (known c).isSome ∧ (known d).isSome := by
  have full := noGuess a b c d (by intro h'; simp [mayExplain, h'] at h)
  exact ⟨full.1, full.2.1, full.2.2.1, full.2.2.2.1⟩

inductive Consent where
  | applies | limited | other
  deriving DecidableEq, Repr

inductive Scope where
  | general | localOnly | absent
  deriving DecidableEq, Repr

def scope (candidate : Bool) (consent : Consent) : Scope :=
  match candidate, consent with
  | true, .applies => .general
  | true, .limited => .localOnly
  | _, _ => .absent

theorem confirmedExactly (candidate : Bool) (consent : Consent) :
    scope candidate consent = .general ↔ candidate ∧ consent = .applies := by
  cases candidate <;> cases consent <;> decide

theorem localDoesNotGeneralize (candidate : Bool) :
    scope candidate .limited ≠ .general := by
  cases candidate <;> decide

theorem noApprovalNoRule (candidate : Bool) : scope candidate .other = .absent := by
  cases candidate <;> rfl

theorem noRuleWithoutCandidate (consent : Consent) : scope false consent = .absent := by
  cases consent <;> rfl

theorem noRuleFromUncertainty (a b : Reply) (consent : Consent)
    (h : (known a).isNone ∨ (known b).isNone) :
    scope (mayExplain [a,b]) consent = .absent := by
  cases a <;> cases b <;> simp [known, mayExplain, scope] at h ⊢

def replies := [support, oppose, unsure, reject, skip, own]

def mayStart (count : Nat) (endorsed : Bool) : Bool := count ≥ 2 && endorsed

theorem refusalHasNoBranch (n : Nat) : mayStart n false = false := by
  simp [mayStart]

theorem twoAreNeeded (n : Nat) (h : mayStart n true) : 2 ≤ n := by
  simpa [mayStart] using h

inductive Route where
  | absent | a | b | mixed | grid
  deriving DecidableEq, Repr

def chooseRoute (n : Nat) (yes a b grid : Bool) : Route :=
  if mayStart n yes then
    match a, b with
    | true, true => if grid then .grid else .mixed
    | true, false => .a
    | false, true => .b
    | _, _ => .absent
  else .absent

def routeOf (rows : List (Bool × Bool)) (grid : Bool) :=
  chooseRoute rows.length (rows.any Prod.snd) (rows.any Prod.fst) (rows.any fun row => !row.1) grid

theorem routeIndependentOfOrder {xs ys : List (Bool × Bool)} (h : xs.Perm ys) (grid : Bool) :
    routeOf xs grid = routeOf ys grid := by
  unfold routeOf
  rw [h.length_eq, h.any_eq (f := Prod.snd), h.any_eq (f := Prod.fst), h.any_eq (f := fun row => !row.1)]

theorem mixedDoesNotTakeSides (n : Nat) (yes grid : Bool) :
    chooseRoute n yes true true grid ≠ .a ∧ chooseRoute n yes true true grid ≠ .b := by
  unfold chooseRoute
  split <;> cases grid <;> decide

theorem bothSidesAreTested (n : Nat) (h : 2 ≤ n) (grid : Bool) :
    chooseRoute n true true true grid = if grid then .grid else .mixed := by
  simp [chooseRoute, mayStart, h]

theorem noRoutedRefusals (n : Nat) (a b grid : Bool) :
    chooseRoute n false a b grid = .absent := by
  simp [chooseRoute, refusalHasNoBranch]

def routeCode : Route → String
  | .absent => "-"
  | .a => "a"
  | .b => "b"
  | .mixed => "m"
  | .grid => "g"

def retain (before after : Route) (was now : Bool) : Bool :=
  before != .absent && before == after && was == now

theorem retainedPath (before after : Route) (was now : Bool) :
    retain before after was now ↔ before ≠ .absent ∧ before = after ∧ was = now := by
  simp [retain, and_assoc]

theorem newAssumptionRequiresReview (before after : Route) :
    retain before after false true = false := by simp [retain]

theorem newOppositionRequiresReview (n : Nat) (yes side grid was now : Bool) :
    retain (if side then .a else .b) (chooseRoute n yes true true grid) was now = false := by
  have h := mixedDoesNotTakeSides n yes grid
  cases side <;> simp [retain, Ne.symm h.1, Ne.symm h.2]

def inquiryPlaces (planned selected pending limit : Nat) : Nat :=
  min pending (max (limit - planned) (2 - selected))

def displaced (planned selected pending limit : Nat) : Nat :=
  planned + inquiryPlaces planned selected pending limit - 6

theorem availableInquiriesReserved (planned selected pending limit : Nat) :
    min 2 (selected + pending) ≤ selected + inquiryPlaces planned selected pending limit := by
  unfold inquiryPlaces
  omega

theorem noUnavailableInquiryScheduled (planned selected pending limit : Nat) :
    inquiryPlaces planned selected pending limit ≤ pending := by
  exact Nat.min_le_left _ _

theorem enoughOtherSlots (planned selected pending limit : Nat)
    (within : selected ≤ planned) (cap : planned ≤ 6) (goal : limit ≤ 6) :
    displaced planned selected pending limit ≤ planned - selected := by
  unfold displaced inquiryPlaces
  omega

theorem atMostSixGroups (planned selected pending limit : Nat) (goal : limit ≤ 6) :
    planned - displaced planned selected pending limit +
      inquiryPlaces planned selected pending limit ≤ 6 := by
  unfold displaced inquiryPlaces
  omega

theorem noUnnecessaryReplacement (planned selected pending limit : Nat)
    (cap : planned ≤ 6) (goal : limit ≤ 6) (enough : 2 ≤ selected + (6 - planned)) :
    displaced planned selected pending limit = 0 := by
  unfold displaced inquiryPlaces
  omega

def reschedule (pending : List Nat) (key : Nat) : List Nat :=
  if key ∈ pending then pending else pending ++ [key]

theorem revisedIsPending (pending : List Nat) (key : Nat) :
    key ∈ reschedule pending key := by
  unfold reschedule
  split <;> simp_all

theorem otherRoundsStayPending (pending : List Nat) (key other : Nat) (h : other ≠ key) :
    other ∈ reschedule pending key ↔ other ∈ pending := by
  unfold reschedule
  split <;> simp [h]

theorem currentRoundStaysFirst (current key : Nat) (pending : List Nat) :
    (reschedule (current :: pending) key).head? = some current := by
  unfold reschedule
  split <;> rfl

theorem repeatedEditPreservesOrder (pending : List Nat) (key : Nat) :
    reschedule (reschedule pending key) key = reschedule pending key := by
  exact ite_eq_left (revisedIsPending pending key)

theorem rescheduleNoDuplicates (pending : List Nat) (key : Nat) (h : pending.Nodup) :
    (reschedule pending key).Nodup := by
  unfold reschedule
  split
  · exact h
  · rename_i missing
    rw [List.nodup_append]
    refine ⟨h, by simp, ?_⟩
    simp
    intro a mem same
    exact missing (same ▸ mem)

inductive Effect where
  | changed | same | rejected | uncertain | absent
  deriving DecidableEq, Repr

def effect (original reply : Reply) : Effect :=
  match known original, reply with
  | none, _ => .absent
  | some _, reject => .rejected
  | some _, unsure => .uncertain
  | some a, r => match known r with
    | none => .absent
    | some b => if a == b then .same else .changed

theorem changeRequiresTwoChoices (original reply : Reply) :
    effect original reply = .changed ↔
    (original = support ∧ reply = oppose ∨ original = oppose ∧ reply = support) := by
  cases original <;> cases reply <;> decide

theorem sameRequiresTwoChoices (original reply : Reply) :
    effect original reply = .same ↔
    (original = support ∧ reply = support ∨ original = oppose ∧ reply = oppose) := by
  cases original <;> cases reply <;> decide

theorem objectionIsNotReversal (a : Reply) :
    effect a reject ≠ .changed ∧ effect a unsure ≠ .changed := by
  cases a <;> decide

def reportSide (side : Option Bool) (withdrawn : Bool) (result : Effect) : Option Bool :=
  if withdrawn || result == .changed then none else side

theorem noAutomaticFlip (side : Option Bool) (withdrawn : Bool) (result : Effect) :
    reportSide side withdrawn result = none ∨ reportSide side withdrawn result = side := by
  unfold reportSide
  split <;> simp

theorem noDirectionAfterReversal (side : Option Bool) (withdrawn : Bool) :
    reportSide side withdrawn .changed = none := by
  cases withdrawn <;> rfl

theorem noDirectionWithoutEndorsement (withdrawn : Bool) (result : Effect) :
    reportSide none withdrawn result = none := by
  simp [reportSide]

def effectCode : Effect → String
  | .changed => "c"
  | .same => "s"
  | .rejected => "r"
  | .uncertain => "u"
  | .absent => "-"

def sideCode : Option Bool → String
  | some true => "a"
  | some false => "b"
  | none => "-"

def allOutcomes :=
  replies.flatMap fun a => replies.flatMap fun b =>
    replies.flatMap fun c => replies.map fun d => digit (classify a b c d)

def decisions : Nat → List (List Reply)
  | 0 => [[]]
  | n+1 => replies.flatMap fun r => (decisions n).map (r :: ·)

def scopeCode : Scope → String
  | .general => "g"
  | .localOnly => "l"
  | .absent => "-"

def main (args : List String) : IO Unit := do
  let maxCases := args.head!.toNat!
  let topicCount := args[1]!.toNat!
  let places := (List.range 7).flatMap fun n =>
    (List.range (n + 1)).flatMap fun s => (List.range (topicCount + 1)).flatMap fun m =>
      [4,5,6].map fun limit =>
        toString (inquiryPlaces n s m limit) ++ toString (displaced n s m limit)
  IO.println ("inquiryPlaces " ++ String.join places)
  let starts := (List.range (maxCases + 1)).flatMap fun n =>
    [false,true].map fun yes => if mayStart n yes then "1" else "0"
  IO.println ("inquiryStarts " ++ String.join starts)
  let routes := (List.range (maxCases + 1)).flatMap fun n =>
    [false,true].flatMap fun yes => [false,true].flatMap fun a =>
      [false,true].flatMap fun b => [false,true].map fun grid => routeCode (chooseRoute n yes a b grid)
  IO.println ("inquiryRoutes " ++ String.join routes)
  let paths := [Route.absent, .a, .b, .mixed, .grid]
  let retained := paths.flatMap fun before => paths.flatMap fun after =>
    [false,true].flatMap fun was => [false,true].map fun now =>
      if retain before after was now then "1" else "0"
  IO.println ("retainInquiry " ++ String.join retained)
  let schedules := (List.range 7).flatMap fun n =>
    (List.range (max 1 n)).flatMap fun i => (List.range (n + 1)).map fun key =>
      String.join ((reschedule ((List.range n).drop i) key).map toString) ++ "."
  IO.println ("reschedule " ++ String.join schedules)
  let effects := replies.flatMap fun a => replies.map fun b => effectCode (effect a b)
  IO.println ("condition " ++ String.join effects)
  let sides := [some true, some false, none].flatMap fun s =>
    [false,true].flatMap fun w =>
      [Effect.changed, .same, .rejected, .uncertain, .absent].map fun e => sideCode (reportSide s w e)
  IO.println ("checkedDirection " ++ String.join sides)
  IO.println ("pattern " ++ String.join allOutcomes)
  let permits := [2,3,4].flatMap fun n =>
    (decisions n).map fun choices => if mayExplain choices then "1" else "0"
  IO.println ("permits " ++ String.join permits)
  let scopes := [false,true].flatMap fun b =>
    [Consent.applies, .limited, .other].map fun c => scopeCode (scope b c)
  IO.println ("scope " ++ String.join scopes)
