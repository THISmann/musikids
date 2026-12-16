import type { ActivityKind, QuestionType, RoadmapStepEdit } from "../../../services/api/contracts/admin";
import type { IconName } from "../../../ui/components/Icon";
import type { TagTone } from "../../../ui/components/primitives";

export const STEP_STATE_TAG: Record<RoadmapStepEdit["state"], { label: string; tone: TagTone }> = {
  published: { label: "Publié", tone: "ok" },
  modified: { label: "Modifié", tone: "warn" },
  new: { label: "Nouveau", tone: "lilac" },
};

export const ACTIVITY_KINDS: Record<ActivityKind, { label: string; icon: IconName; hint: string }> = {
  listen: { label: "Écoute", icon: "headphones", hint: "Audio" },
  theory: { label: "Théorie", icon: "text", hint: "Texte, images" },
  example: { label: "Exemple", icon: "music", hint: "Partition + audio" },
  song: { label: "Chanson", icon: "mic", hint: "À chanter" },
  video: { label: "Vidéo", icon: "video", hint: "Facultative" },
};

export const QUESTION_TYPES: Record<QuestionType, string> = {
  "mcq-image": "QCM image",
  "mcq-audio": "QCM audio",
  "mcq-text": "QCM texte",
  truefalse: "Vrai / Faux",
  clapback: "Clapback",
  order: "Ordre",
};
