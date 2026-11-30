// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

// Onboarding → Single, the People App's wizard: personal details, job
// details, review, create. Admin only.
//
// Back keeps what was entered; Next checks the step it leaves. When the job
// details open, the NIC/Passport is looked up, so a returning employee is
// recognised — and their former work email filled in — and someone employed
// now isn't onboarded twice.

import { useRef, useState } from "react";
import { Alert, Box, Button, Card, Step, StepLabel, Stepper } from "@wso2/oxygen-ui";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { Employee } from "@features/my/api/types";
import PeopleOpsShell from "../components/PeopleOpsShell";
import { ONBOARDING_EYEBROW } from "../reports/reportRoutes";
import { useCreateEmployee, useReturningEmployee } from "../api/useOnboarding";
import { useEpfCheck } from "../api/useEditorLists";
import GeneralInfoFields, { type ProbationState } from "../employees/GeneralInfoFields";
import { useGeneralEditorData } from "../employees/useGeneralEditorData";
import PersonalInfoStep from "../onboarding/PersonalInfoStep";
import ReviewStep from "../onboarding/ReviewStep";
import {
  EMPTY_JOB,
  EMPTY_PERSONAL,
  identityNotice,
  jobProblems,
  personalProblems,
  toCreatePayload,
  type JobDraft,
  type PersonalDraft,
  type ReturningEmployee,
} from "../onboarding/onboarding";

const STEPS = ["Personal info", "Job info", "Review"];

/** Whether an EPF is taken, for the EPF asked about; null when the check failed. */
type EpfCheck = { epf: string; taken: boolean | null };

// No record yet: the job lists have no current values to keep offering.
const NO_RECORD = { employeeId: "" } as Employee;

export default function SingleOnboardingPage() {
  return (
    <PeopleOpsShell
      eyebrow={ONBOARDING_EYEBROW}
      title="Onboarding"
      subtitle="Complete the steps below to add a new employee to the system"
    >
      <Wizard />
    </PeopleOpsShell>
  );
}

function Wizard() {
  const [step, setStep] = useState(0);
  const [personal, setPersonal] = useState<PersonalDraft>(EMPTY_PERSONAL);
  const [job, setJob] = useState<JobDraft>(EMPTY_JOB);
  const [probation, setProbation] = useState<ProbationState>({ added: false, internshipMonths: 0 });
  const [lookupEmail, setLookupEmail] = useState("");
  const [tried, setTried] = useState<boolean[]>([false, false]);
  // The EPF check's answer, for the EPF it was asked about; null when it failed.
  const [epfCheck, setEpfCheck] = useState<EpfCheck | null>(null);
  // What Next is waiting on: the EPF check or the NIC/passport's.
  const [checking, setChecking] = useState<"EPF" | "NIC/passport" | null>(null);
  // The check in flight, so leaving the field and clicking Next — one click
  // does both — share one request.
  const epfRequest = useRef<{ epf: string; answer: Promise<boolean | null> } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmationContent | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const data = useGeneralEditorData(NO_RECORD, job, lookupEmail, step >= 1);
  const returning = useReturningEmployee(personal.nicOrPassport, step >= 1);
  const epfTaken = useEpfCheck();
  const create = useCreateEmployee();
  const { showSuccess } = useNotifications();

  // A returning employee is rehired under a work email they held before, so
  // it's filled in for them: into an empty field, or over one filled in for
  // an earlier NIC/passport. That one is taken back when the NIC/passport is
  // corrected to someone else, or it would be the new hire's — a leaver's
  // address counts as free. An email the admin typed is left alone.
  const [prefilledFor, setPrefilledFor] = useState<ReturningEmployee | null | undefined>(undefined);
  const [prefilledEmail, setPrefilledEmail] = useState<string | null>(null);
  if (returning.isSuccess && returning.data !== prefilledFor) {
    setPrefilledFor(returning.data);
    const former = returning.data?.isCurrentEmployee ? null : (returning.data?.formerWorkEmail ?? null);
    const typed = job.workEmail.trim();
    if (!typed || typed === prefilledEmail) {
      const email = former ?? "";
      if (email !== job.workEmail) {
        setJob((j) => ({ ...j, workEmail: email }));
        setLookupEmail(email);
      }
      setPrefilledEmail(former);
    } else {
      setPrefilledEmail(null);
    }
  }

  // A relocation link that can't be sent — the work email cleared, or the
  // earlier employments no longer allow it — is dropped. The next edit keeps
  // it dropped, so an email typed back offers Relocation again, unticked:
  // nothing is linked that wasn't ticked where it could be seen.
  const current = data.staleLink ? { ...job, continuousServiceRecord: null } : job;

  const epf = current.epf.trim();
  const checked = epfCheck && epfCheck.epf === epf ? epfCheck : null;
  const personalErrors = personalProblems(personal);
  // The job step's problems given an answer from the EPF check (or none yet).
  const jobErrorsWith = (answer: EpfCheck | null) => {
    const errors = jobProblems(current, {
      ...data.context,
      nameOfEmploymentType: data.nameOfEmploymentType,
      epfTaken: answer?.taken ?? undefined,
    });
    if (!errors.epf && answer && answer.taken === null) errors.epf = "Failed to validate EPF";
    return errors;
  };
  const jobErrors = jobErrorsWith(checked);
  const notice = identityNotice(
    returning.data,
    current.workEmail.trim(),
    data.priorEmploymentsSettled ? data.serviceRecords : null,
  );
  // Someone employed now can't be onboarded again.
  const blocked = notice?.severity === "error";
  const problems = [personalErrors, jobErrors];

  // Whether an EPF is taken, null when the check failed. A check already in
  // flight for the same EPF is shared; once it's answered, the next ask is new,
  // so a failed one can be tried again.
  const askEpf = (value: string): Promise<boolean | null> => {
    const inFlight = epfRequest.current;
    if (inFlight && inFlight.epf === value) return inFlight.answer;
    const answer: Promise<boolean | null> = epfTaken(value)
      .then(
        (taken) => taken,
        () => null,
      )
      .finally(() => {
        if (epfRequest.current?.answer === answer) epfRequest.current = null;
      });
    epfRequest.current = { epf: value, answer };
    return answer;
  };

  const onEpfSettled = async (value: string) => {
    if (!value) return setEpfCheck(null);
    setEpfCheck({ epf: value, taken: await askEpf(value) });
  };

  const next = async () => {
    setTried((t) => t.map((v, i) => (i === step ? true : v)));
    // Next waits for the EPF check, as the People App's did: clicked straight
    // after typing one, it would otherwise move on before the answer came,
    // and a taken EPF would only be refused at Create. One not yet answered
    // for, or whose check failed, is asked about now.
    let answer = checked;
    if (step === 1 && epf && !jobErrorsWith(null).epf && (answer?.taken ?? null) === null) {
      setChecking("EPF");
      answer = { epf, taken: await askEpf(epf) };
      setChecking(null);
      setEpfCheck(answer);
    }
    const stepProblems = step === 1 ? jobErrorsWith(answer) : problems[step];
    if (Object.keys(stepProblems).length > 0) return;
    if (step === 1 && !(await identityClear())) return;
    setStep((s) => s + 1);
  };

  // Whether the NIC/passport lets them move on. Asked now if it hasn't
  // answered, or failed (the warning and its Try again say so): someone
  // employed now is refused here, not after the whole form. An answer that
  // only arrives now and names a former employee, or takes back a work email
  // filled in for an earlier one, holds the step too, so the notice and the
  // work email are seen first.
  const identityClear = async (): Promise<boolean> => {
    if (returning.isSuccess) return !blocked;
    setChecking("NIC/passport");
    const answer = await returning.refetch({ cancelRefetch: false });
    setChecking(null);
    return answer.isSuccess && !answer.data?.latestEmployment && prefilledEmail === null;
  };

  const reset = () => {
    setStep(0);
    setPersonal(EMPTY_PERSONAL);
    setJob(EMPTY_JOB);
    setProbation({ added: false, internshipMonths: 0 });
    setLookupEmail("");
    setTried([false, false]);
    setEpfCheck(null);
    setPrefilledFor(undefined);
    setPrefilledEmail(null);
  };

  const submit = async () => {
    setFailure(null);
    try {
      await create.mutateAsync(toCreatePayload(personal, current, data.nameOfEmploymentType));
      showSuccess("Employee created successfully!");
      reset();
    } catch (err) {
      setFailure(`Couldn't create the employee. ${describeError(err)}`);
    }
  };

  return (
    <Box sx={{ maxWidth: 1200 }}>
      <Stepper activeStep={step} sx={{ mb: 3 }}>
        {STEPS.map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      {failure && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {failure}
        </Alert>
      )}

      {step === 0 && (
        <Card variant="outlined" sx={{ p: 2.5 }}>
          <PersonalInfoStep draft={personal} onChange={setPersonal} errors={tried[0] ? personalErrors : {}} />
        </Card>
      )}

      {step === 1 && (
        <Card variant="outlined" sx={{ p: 2.5 }}>
          {notice && (
            <Alert severity={notice.severity} sx={{ mb: 2 }}>
              {notice.message}
            </Alert>
          )}
          {/* Failed, it would read as a new joiner: no notice, and their
              earlier work email not filled in. */}
          {returning.isError && (
            <Alert
              severity="warning"
              sx={{ mb: 2 }}
              action={
                <Button size="small" color="inherit" onClick={() => void returning.refetch()} disabled={returning.isFetching}>
                  Try again
                </Button>
              }
            >
              Couldn&apos;t check whether this NIC/passport belongs to a former employee.
            </Alert>
          )}
          {data.isError && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              Some of the lists to choose from couldn&apos;t be loaded, so a few fields may be missing options.
            </Alert>
          )}
          <GeneralInfoFields
            employeeId=""
            before={EMPTY_JOB}
            draft={current}
            onChange={(next) => setJob((j) => ({ ...j, ...next }))}
            probation={probation}
            onProbationChange={setProbation}
            onEmailSettled={setLookupEmail}
            // The EPF's answer is said as soon as it's in, like the People App.
            errors={tried[1] ? jobErrors : jobErrors.epf ? { epf: jobErrors.epf } : {}}
            data={data}
            becomingLeaver={false}
            // Held while Next waits on a check, so what moves on is what was checked.
            disabled={create.isPending || checking !== null}
            onboarding={{
              employeeId: job.employeeId,
              onEmployeeIdChange: (employeeId) => setJob((j) => ({ ...j, employeeId })),
              employeeIdError: tried[1] ? jobErrors.employeeId : undefined,
              onEpfSettled: (value) => void onEpfSettled(value),
            }}
          />
        </Card>
      )}

      {step === 2 && (
        <ReviewStep personal={personal} job={current} internshipMonths={probation.internshipMonths} data={data} />
      )}

      <Box sx={{ display: "flex", justifyContent: "space-between", mt: 2.5 }}>
        <Button
          variant="outlined"
          onClick={() => setStep((s) => s - 1)}
          disabled={step === 0 || create.isPending || checking !== null}
        >
          Back
        </Button>
        {step < 2 ? (
          <Button variant="contained" onClick={() => void next()} disabled={checking !== null}>
            {checking ? `Checking ${checking}…` : "Next"}
          </Button>
        ) : (
          <Button
            variant="contained"
            disabled={create.isPending || blocked}
            onClick={() =>
              setConfirm({
                title: "Confirm Employee Creation",
                text: "Are you sure you want to create this employee?",
                confirmLabel: "Confirm",
                confirmColor: "primary",
                confirmAction: () => void submit(),
              })
            }
          >
            {create.isPending ? "Creating…" : "Create employee"}
          </Button>
        )}
      </Box>
      <ConfirmationDialog content={confirm} onClose={() => setConfirm(null)} />
    </Box>
  );
}
