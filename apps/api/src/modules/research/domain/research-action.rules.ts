import type { NotificationChannel } from '@buywise/dtos';
import type { UserPreferenceDto } from '@buywise/dtos/me';
import type {
  ActionPreferencePatchDto,
  ActionProposalStatus,
  ClarificationQuestionDto,
  ProposedActionDto,
  ProposedActionType,
} from '@buywise/dtos/research';

export function doesActionRequireAccount(type: ProposedActionType): boolean {
  return (
    type === 'CREATE_PRICE_ALERT' ||
    type === 'SAVE_PRODUCT' ||
    type === 'SET_USER_PREFERENCE'
  );
}

export function canTransitionActionStatus(
  from: ActionProposalStatus,
  to: ActionProposalStatus,
): boolean {
  if (from === 'NEEDS_INPUT') {
    return to === 'CANCELLED';
  }
  if (from === 'READY_TO_CONFIRM') {
    return to === 'EXECUTING' || to === 'CANCELLED';
  }
  if (from === 'EXECUTING') {
    return to === 'EXECUTED' || to === 'READY_TO_CONFIRM';
  }
  return false;
}

export function hasNonEmptyPreferencePatch(
  patch?: ActionPreferencePatchDto,
): boolean {
  if (!patch) {
    return false;
  }
  const hasNotifications = Boolean(
    patch.notifications &&
    (patch.notifications.email !== undefined ||
      patch.notifications.inApp !== undefined ||
      patch.notifications.webPush !== undefined),
  );
  return (
    hasNotifications ||
    patch.country !== undefined ||
    patch.currency !== undefined ||
    patch.budgetSensitivity !== undefined ||
    patch.longevityPreference !== undefined ||
    patch.repairabilityImportance !== undefined ||
    patch.warrantyImportance !== undefined ||
    patch.localSellerPreference !== undefined ||
    patch.premiumPreference !== undefined
  );
}

export function buildAmbiguousProductClarification(
  candidates: ReadonlyArray<{ id: string; name: string }>,
): ClarificationQuestionDto {
  return {
    key: 'target_product',
    question: 'Which product would you like to use for this action?',
    options: candidates.slice(0, 4).map((c) => c.name.slice(0, 120)),
  };
}

export function mergePreferenceWithPatch(
  preference: UserPreferenceDto | null,
  patch?: ActionPreferencePatchDto,
): UserPreferenceDto | null {
  if (!patch) {
    return preference;
  }
  const baseNotif = preference?.notifications ?? {
    email: false,
    webPush: false,
    inApp: false,
  };
  const mergedNotif = {
    email: patch.notifications?.email ?? baseNotif.email,
    webPush: patch.notifications?.webPush ?? baseNotif.webPush,
    inApp: patch.notifications?.inApp ?? baseNotif.inApp,
  };
  if (!preference) {
    return {
      id: null,
      userId: 'pending',
      country: patch.country ?? null,
      currency: patch.currency ?? null,
      locale: null,
      budgetSensitivity: patch.budgetSensitivity ?? null,
      longevityPreference: patch.longevityPreference ?? null,
      repairabilityImportance: patch.repairabilityImportance ?? null,
      warrantyImportance: patch.warrantyImportance ?? null,
      localSellerPreference: patch.localSellerPreference ?? null,
      premiumPreference: patch.premiumPreference ?? null,
      preferredBrandIds: [],
      avoidedBrandIds: [],
      notifications: mergedNotif,
      createdAt: null,
      updatedAt: null,
    };
  }
  return {
    ...preference,
    ...(patch.country !== undefined ? { country: patch.country } : {}),
    ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
    notifications: mergedNotif,
  };
}

export function computeNotificationPreferenceNeeds(
  requestedChannels: readonly NotificationChannel[],
  preference: UserPreferenceDto | null,
): {
  missingFields: string[];
  suggestedPatch?: ActionPreferencePatchDto;
  clarification?: ClarificationQuestionDto;
} {
  const needsEmail =
    requestedChannels.includes('EMAIL') &&
    (!preference || !preference.notifications.email);
  const needsInApp =
    requestedChannels.includes('IN_APP') &&
    (!preference || !preference.notifications.inApp);
  const needsWebPush =
    requestedChannels.includes('WEB_PUSH') &&
    (!preference || !preference.notifications.webPush);

  const missingFields: string[] = [];
  const notificationsPatch: {
    email?: boolean;
    inApp?: boolean;
    webPush?: boolean;
  } = {};

  if (needsEmail) {
    missingFields.push('preference.notifications.email');
    notificationsPatch.email = true;
  }
  if (needsInApp) {
    missingFields.push('preference.notifications.inApp');
    notificationsPatch.inApp = true;
  }
  if (needsWebPush) {
    missingFields.push('preference.notifications.webPush');
    notificationsPatch.webPush = true;
  }

  if (missingFields.length === 0) {
    return { missingFields: [] };
  }

  const channelNames = [
    ...(needsEmail ? ['Email'] : []),
    ...(needsInApp ? ['In-app inbox'] : []),
    ...(needsWebPush ? ['Web push'] : []),
  ].join(' & ');

  return {
    missingFields,
    suggestedPatch: { notifications: notificationsPatch },
    clarification: {
      key: 'enable_notification_channels',
      question: `${channelNames} notifications are currently off in your preferences. Enable ${channelNames} notifications and save to your preferences?`,
      options: [`Yes, enable ${channelNames}`, 'Use In-app only'],
    },
  };
}

export function evaluateAlertActionSlots(input: {
  action: Extract<ProposedActionDto, { type: 'CREATE_PRICE_ALERT' }>;
  preference: UserPreferenceDto | null;
  hasActivePriceBaseline: boolean;
  availableSellers?: ReadonlyArray<{ sellerId: string; sellerName: string }>;
  sellerScopeAnswered?: boolean;
}): {
  status: 'NEEDS_INPUT' | 'READY_TO_CONFIRM';
  missingFields: string[];
  clarifications: ClarificationQuestionDto[];
  preferencePatch?: ActionPreferencePatchDto;
} {
  const missingFields: string[] = [];
  const clarifications: ClarificationQuestionDto[] = [];

  if (
    input.action.alertType === 'PERCENT_DROP' &&
    !input.hasActivePriceBaseline
  ) {
    missingFields.push('targetPriceMinor');
    clarifications.push({
      key: 'target_price',
      question: `No live baseline price is recorded yet for ${input.action.productName}. What target price (${input.action.currency}) should trigger your alert?`,
      options: [],
    });
  } else if (
    input.action.alertType === 'TARGET_PRICE' &&
    !input.action.targetPriceMinor
  ) {
    missingFields.push('targetPriceMinor');
    clarifications.push({
      key: 'target_price',
      question: `What target price (${input.action.currency}) should trigger the alert for ${input.action.productName}?`,
      options: [],
    });
  } else if (
    input.action.alertType === 'PERCENT_DROP' &&
    !input.action.percentDrop
  ) {
    missingFields.push('percentDrop');
    clarifications.push({
      key: 'percent_drop',
      question: `What percentage price drop should trigger the alert for ${input.action.productName}?`,
      options: ['5%', '10%', '15%', '20%'],
    });
  }

  const prefNeeds = computeNotificationPreferenceNeeds(
    input.action.channels,
    input.preference,
  );
  if (prefNeeds.missingFields.length > 0) {
    missingFields.push(...prefNeeds.missingFields);
    if (prefNeeds.clarification && clarifications.length < 3) {
      clarifications.push(prefNeeds.clarification);
    }
  }

  if (
    !input.sellerScopeAnswered &&
    (input.availableSellers?.length ?? 0) > 0 &&
    clarifications.length < 3
  ) {
    missingFields.push('sellerScope');
    clarifications.push({
      key: 'seller_scope',
      question:
        'Track price drops from any verified store, or a specific online platform?',
      options: [
        'Any verified store',
        ...(input.availableSellers ?? []).slice(0, 4).map((s) => s.sellerName),
      ],
    });
  }

  if (clarifications.length > 0) {
    return {
      status: 'NEEDS_INPUT',
      missingFields,
      clarifications: clarifications.slice(0, 3),
      ...(prefNeeds.suggestedPatch
        ? { preferencePatch: prefNeeds.suggestedPatch }
        : {}),
    };
  }

  return {
    status: 'READY_TO_CONFIRM',
    missingFields: [],
    clarifications: [],
    ...(prefNeeds.suggestedPatch
      ? { preferencePatch: prefNeeds.suggestedPatch }
      : {}),
  };
}

export interface ParsedPendingReply {
  readonly productQuery?: string;
  readonly url?: string;
  readonly targetPriceMinor?: number;
  readonly percentDrop?: number;
  readonly channels?: NotificationChannel[];
  readonly preferencePatch?: ActionPreferencePatchDto;
  readonly sellerSelection?: string;
}

export function parsePendingActionReply(
  userMessage: string,
  pendingProposal: {
    readonly action: ProposedActionDto;
    readonly clarifications: readonly ClarificationQuestionDto[];
    readonly preferencePatch?: ActionPreferencePatchDto;
  },
): ParsedPendingReply {
  const trimmed = userMessage.trim();
  const urlMatch = trimmed.match(/https?:\/\/\S+/i);
  const url = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : undefined;

  let targetPriceMinor: number | undefined;
  const priceMatch = trimmed.match(
    /(?:target[_\s]+price\s*:\s*|below\s+|under\s+|at\s+|^)(\d+(?:\.\d+)?)\s*(k)?\b/i,
  );
  if (priceMatch?.[1]) {
    const rawNum = Number(priceMatch[1]);
    if (Number.isFinite(rawNum) && rawNum > 0) {
      const major = priceMatch[2] ? rawNum * 1000 : rawNum;
      targetPriceMinor = Math.round(major * 100);
    }
  }

  let percentDrop: number | undefined;
  const pctMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch?.[1]) {
    const pct = Number(pctMatch[1]);
    if (Number.isFinite(pct) && pct > 0 && pct <= 95) {
      percentDrop = pct;
    }
  }

  let channels: NotificationChannel[] | undefined;
  let preferencePatch: ActionPreferencePatchDto | undefined =
    pendingProposal.preferencePatch;

  if (/use\s+in-app\s+only/i.test(trimmed)) {
    channels = ['IN_APP'];
    preferencePatch = undefined;
  } else if (/yes,\s*enable/i.test(trimmed)) {
    const lower = trimmed.toLowerCase();
    preferencePatch = {
      ...preferencePatch,
      notifications: {
        ...preferencePatch?.notifications,
        ...(lower.includes('email') ? { email: true } : {}),
        ...(lower.includes('in-app') ? { inApp: true } : {}),
        ...(lower.includes('web push') ? { webPush: true } : {}),
      },
    };
  }

  let productQuery: string | undefined;
  const productClarification = pendingProposal.clarifications.find(
    (c) => c.key === 'target_product' || c.key === 'product_url',
  );
  if (productClarification && !url) {
    const matchedOption = productClarification.options.find((opt) =>
      trimmed.toLowerCase().includes(opt.toLowerCase()),
    );
    if (matchedOption) {
      productQuery = matchedOption;
    } else if (!priceMatch && !pctMatch && trimmed.length >= 2) {
      productQuery = trimmed
        .replace(/^target_product\s*:\s*/i, '')
        .slice(0, 200);
    }
  }

  let sellerSelection: string | undefined;
  const sellerClarification = pendingProposal.clarifications.find(
    (c) => c.key === 'seller_scope',
  );
  if (sellerClarification) {
    if (/any\s+verified\s+store|any\s+store/i.test(trimmed)) {
      sellerSelection = 'ANY';
    } else {
      const matchedSeller = sellerClarification.options.find(
        (opt) =>
          opt !== 'Any verified store' &&
          trimmed.toLowerCase().includes(opt.toLowerCase()),
      );
      if (matchedSeller) {
        sellerSelection = matchedSeller;
      }
    }
  }

  return {
    ...(productQuery ? { productQuery } : {}),
    ...(url ? { url } : {}),
    ...(targetPriceMinor !== undefined ? { targetPriceMinor } : {}),
    ...(percentDrop !== undefined ? { percentDrop } : {}),
    ...(channels ? { channels } : {}),
    ...(preferencePatch ? { preferencePatch } : {}),
    ...(sellerSelection ? { sellerSelection } : {}),
  };
}
