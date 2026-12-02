# Public results and admin review

Anyone can submit singles or doubles results from the Matches form. Every
submission, including an admin's, waits in the review queue. The existing editor
unlock is required by the static app for Confirm/Reject and player management.
The former immediate `addMatch` operation is no longer exposed by the static
connector.

Pending results are stored in the existing `matches` array with `status:
"pending"`, a unique ID, canonical participants, integer scores and a submission
timestamp. This keeps the existing Firestore document shape and rules unchanged.
No player rating, uncertainty, record, chart, activity or official match count
changes at submission time. The connector splits pending reports from confirmed
history before delivering data to either the homepage or player profiles.

Confirming a result runs the shared rating calculation against current ratings,
appends the official match, and removes the pending report in one Firestore
transaction. Its official date is the confirmation time, so out-of-order reviews
do not backdate uncertainty or invalidate later results. The original submitted
at timestamp and submission ID are preserved. Revision checks and pending-ID
lookup prevent approving the same result twice. Rejection removes only the report.

Undo finds the latest confirmed match even if a new report arrived afterward.
Backups retain both official history and the queue; schema restoration preserves
review metadata. Explicit rating replays refuse pending reports until they are
reviewed, preventing an unconfirmed game from entering historical recalculations.

The rating formula and separate singles/doubles pools are unchanged. Automated
coverage includes public submission, editor-only review, stale/repeated approvals,
invalid participants/scores, rejection, migration/backup round trips, pending
exclusion from derived statistics, and undo with pending reports present.
