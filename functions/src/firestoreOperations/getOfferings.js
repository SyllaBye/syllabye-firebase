const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldPath } = require("firebase-admin/firestore")

const db = getFirestore()



exports.getOfferings = onCall(async (request) => {
    const authId = request.auth?.uid
    if (!authId) {
        throw new HttpsError("unauthenticated", "Unauthorized: No auth ID found in request")
    }
    // TODO: Add authorization check (if applicable)
    // Recommended Authorization:
    // All professors
    // All admins


    // read the incoming request
    const {
        cursor = null,
        filters: {
            statusKeys = null,
            semesterKey = null,
            subjectKey = null,
            professorKey = null
        } = {},
        pageSize = 10
    } = request.data ?? {}


    // filter the offerings
    let query = db.collection("offerings")
    if (statusKeys != null && statusKeys.length > 0) {
        query = query.where("statusKey", "in", statusKeys)
    }
    if (semesterKey != null) {
        query = query.where("semesterKey", "==", semesterKey)
    }
    if (subjectKey != null) {
        query = query.where("subjectKey", "==", subjectKey)
    }
    if (professorKey != null) {
        query = query.where("professorKey", "==", professorKey)
    }


    // count how many offerings match the given filters
    const countQuery = query.count()


    // order and paginate the offerings
    query = query.orderBy("semesterKey")
                .orderBy("subjectKey")
                .orderBy("courseCode")
                .orderBy("sectionCodeKey")
                .orderBy(FieldPath.documentId())
    if (cursor != null) {
        query = query.startAfter (
            cursor.semesterKey,
            cursor.subjectKey,
            cursor.courseCode,
            cursor.sectionCodeKey,
            cursor.id
        )
    }
    query = query.limit(pageSize + 1) // try to retreive an extra doc to test if more pages exist


    // get all of the data we need to craft a response
    const [snapshot, countSnapshot] = await Promise.all([
        query.get(),
        countQuery.get()
    ])
    const pageDocs = snapshot.docs.slice(0, pageSize);
    const hasMore = snapshot.docs.length > pageSize;
    const totalCount = countSnapshot.data().count;


    // get the display data associated with each offering (basically a custom join operation)
    const offerings = await Promise.all(pageDocs.map(async (doc) => {
        const data = doc.data()

        const [course, professor, semester, offeringStatus] = await Promise.all([
            db.collection("courses")
                .where("subjectKey", "==", data.subjectKey)
                .where("courseCode", "==", data.courseCode) 
                .get(),
            data.professorKey ? db.collection("users").doc(data.professorKey).get() : null,
            data.semesterKey ? db.collection("semesters").doc(data.semesterKey).get() : null,
            data.statusKey ? db.collection("offering-statuses").doc(data.statusKey).get() : null,
        ])

        if (course.size !== 1) {
            throw new HttpsError("internal", `Data integrity violation: offering ${doc.id} references ${course.size} matching courses.`)
        }

        const courseData = course.docs[0]?.data()
        const professorData = professor?.data()
        const semesterData = semester?.data()
        const statusData = offeringStatus?.data()

        return  {
            id: doc.id,
            fields: data,
            display: {
                courseName: (courseData ? courseData.name : null),
                professorEmail: (professorData ? professorData.email : null),
                professorNameFirst: (professorData ? professorData.nameFirst : null),
                professorNameLast: (professorData ? professorData.nameLast : null),
                semesterName: (semesterData ? semesterData.name : null),
                offeringStatusName: (statusData ? statusData.name : null)
            }
        }
    }))


    // construct a new cursor for the next potential page request
    const lastDoc = pageDocs[pageDocs.length - 1]
    const nextCursor = lastDoc ? {
        semesterKey: lastDoc.get("semesterKey"),
        subjectKey: lastDoc.get("subjectKey"),
        courseCode: lastDoc.get("courseCode"),
        sectionCodeKey: lastDoc.get("sectionCodeKey"),
        id: lastDoc.id
    } : null


    // return stuff
    return {
        offerings: offerings,
        cursor: nextCursor,
        hasMore: hasMore,
        totalCount: totalCount
    }
})