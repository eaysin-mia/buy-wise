"use client"

import { type AskUserToolPart } from "@/modules/ai-agents/dtos/thread.dto"
import { Button } from "@workspace/ui/components/button"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@workspace/ui/components/questionnaire"
import { HelpCircleIcon, SkipForwardIcon } from "lucide-react"

export function QuestionCard({
  part,
  onAnswer,
}: {
  part: AskUserToolPart
  onAnswer: (
    toolCallId: string,
    answers: { question: string; answer: string }[]
  ) => void
}) {
  const questions = part.state === "input-available" ? part.input.questions : []

  return (
    <div className="w-full rounded-2xl border border-border bg-card p-5 text-sm text-card-foreground shadow-sm">
      {questions.length === 0 ? (
        <div className="flex shimmer items-center gap-2 py-3 text-muted-foreground">
          <HelpCircleIcon className="size-4 animate-pulse" />
          Preparing clarifying questions…
        </div>
      ) : (
        <Questionnaire
          key={part.toolCallId}
          defaultItem="q0"
          items={questions.map((question, index) => ({
            choices: question.choices.map((choice) => ({ value: choice })),
            name: `q${index}`,
            required: true,
          }))}
          onSubmit={(event) => {
            event.preventDefault()
            const formData = new FormData(event.currentTarget)
            onAnswer(
              part.toolCallId,
              questions.map((question, index) => ({
                question: question.question,
                answer: String(formData.get(`q${index}`) ?? ""),
              }))
            )
          }}
        >
          <div className="flex items-center justify-between pb-1">
            {questions.length > 1 ? (
              <QuestionnaireProgress />
            ) : (
              <span className="text-xs font-medium text-muted-foreground">
                Clarifying question
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                onAnswer(
                  part.toolCallId,
                  questions.map((question) => ({
                    question: question.question,
                    answer: "Skipped by user",
                  }))
                )
              }}
            >
              <SkipForwardIcon className="mr-1 size-3" />
              Skip questions
            </Button>
          </div>

          {questions.map((question, index) => (
            <QuestionnaireItem key={index} name={`q${index}`} required>
              <QuestionnaireTitle className="text-base font-semibold">
                {question.question}
              </QuestionnaireTitle>
              <QuestionnaireChoices>
                {question.choices.map((choice) => (
                  <QuestionnaireChoice key={choice} value={choice}>
                    {choice}
                  </QuestionnaireChoice>
                ))}
                <QuestionnaireInput
                  aria-label="Another answer"
                  placeholder="Type another answer…"
                />
              </QuestionnaireChoices>
              <QuestionnaireError />
            </QuestionnaireItem>
          ))}

          <QuestionnaireActions className="pt-2">
            <QuestionnairePrevious />
            <QuestionnaireNext>Next</QuestionnaireNext>
            <QuestionnaireSubmit>Answer</QuestionnaireSubmit>
          </QuestionnaireActions>
        </Questionnaire>
      )}
    </div>
  )
}
