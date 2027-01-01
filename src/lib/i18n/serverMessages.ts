import { translate, type Locale, type MessageKey } from "./core";

/** Exact English texts returned by the API routes → their translation keys. Unknown texts pass through. */
export const SERVER_MESSAGE_KEYS: Record<string, MessageKey> = {
  "Choose an existing category": "srv.chooseCategory",
  "Invalid club": "srv.invalidClub",
  Unauthorized: "srv.unauthorized",
  "This pass has expired": "srv.passExpired",
  "Invalid pass": "srv.invalidPass",
  "This pass is for a different event": "srv.passOtherEvent",
  "Check-in has not opened yet": "srv.checkinNotOpen",
  "This student has no RSVP for the event": "srv.noRsvp",
  "Check-in opens 2 hours before the event": "srv.checkinOpensEarly",
  "Check-in for this event is closed": "srv.checkinClosed",
  "RSVP to the event first": "srv.rsvpFirst",
  "You already checked in to this event": "srv.alreadyCheckedIn",
  "This event has already ended": "srv.eventEnded",
  "Membership not found": "srv.membershipNotFound",
  "This club is not accepting members": "srv.clubNotAccepting",
  "You are already a member": "srv.alreadyMember",
  "Your request is already pending": "srv.requestPending",
  "Announcement not found": "srv.announcementNotFound",
  "clubId is required": "srv.clubIdRequired",
  "Assignment not found": "srv.assignmentNotFound",
  "This assignment is not yours": "srv.assignmentNotYours",
  "This assignment was already handled": "srv.assignmentHandled",
  "Club not found": "srv.clubNotFound",
  "Not authenticated": "srv.notAuthenticated",
  "Invalid or expired session": "srv.sessionInvalid",
  "Account is not set up": "srv.accountNotSetUp",
  "You do not have access to this action": "srv.noActionAccess",
  "You do not manage this club": "srv.notYourClub",
  "Event not found": "srv.eventNotFound",
  "Only approved club members can do this": "srv.membersOnly",
  "User not found": "srv.userNotFound",
  "Only students can be assigned as president": "srv.studentsOnlyPresident",
  "This user is already the president": "srv.alreadyPresident",
  "Invalid request body": "srv.invalidBody",
  "AI service unavailable, try again later": "srv.aiUnavailable",
  "Internal server error": "srv.internal",
  "Verify your university email to continue": "srv.emailUnverified",
  "Use a verified university email to continue": "srv.emailDomain",
  "University email domains are not configured": "srv.emailConfig",
  "Too many requests, please try again later": "srv.rateLimited",
  "Admin role is not synchronized; sign in again": "srv.adminMismatch",
  "You already answered this assessment": "srv.alreadyAnswered",
  "This assessment is closed": "srv.assessmentClosed",
  "This club is not active": "srv.clubNotActive",
};

export function localizeServerMessage(message: string, locale: Locale): string {
  const key = SERVER_MESSAGE_KEYS[message];
  return key ? translate(locale, key) : message;
}