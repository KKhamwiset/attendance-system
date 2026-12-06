import { t } from 'elysia';

export const LineModel = {
	bindCodeBody: t.Object({
		classroomId: t.String({ maxLength: 40 })
	}),
	groupsQuery: t.Object({
		classroomId: t.String({ maxLength: 40 })
	})
};

/** The parts of a LINE webhook event this bot reads (https://developers.line.biz/en/reference/messaging-api/#webhook-event-objects). */
export interface LineWebhookEvent {
	type: string;
	replyToken?: string;
	source?: {
		type: 'user' | 'group' | 'room';
		userId?: string;
		groupId?: string;
		roomId?: string;
	};
	message?: { type: string; text?: string };
}
