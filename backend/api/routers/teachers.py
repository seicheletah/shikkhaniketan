import uuid
import io
import pandas
from fastapi import status, HTTPException, APIRouter, Response, UploadFile
from fastapi.responses import StreamingResponse
from backend.core.database import SessionDep
from backend.core.security import TeacherDep, LoginDep
from backend.models import (
    Teacher,
    TeacherCreate,
    TeacherResponse,
    TeacherUpdate,
    TeacherRevenueResponse,
    TeacherRevenueCourseFilter,
    Course,
    CourseResponse,
    CoursePublicResponse,
    CourseUpdate,
    Enrollment,
    Purchase,
    GenericMessage,
)
from sqlmodel import select, col
from sqlalchemy.exc import SQLAlchemyError
from backend.utils import upload_to_s3, check_valid_file
from backend.core.config import settings
from datetime import datetime, date, time, timedelta, timezone
from zoneinfo import ZoneInfo

api_router = APIRouter(prefix="/teachers", tags=["Teachers"])


@api_router.post(
    "/", status_code=status.HTTP_201_CREATED, response_model=TeacherResponse
)
def create_teacher(
    userdata: TeacherCreate, db_session: SessionDep, current_user: TeacherDep
):
    """
    Create teacher.
    """
    if current_user.id is not None:
        teacher = db_session.exec(
            select(Teacher).where(Teacher.user_id == current_user.id)
        ).first()
        if teacher:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="teacher profile already exists",
            )
        phone_no = db_session.exec(
            select(Teacher).where(Teacher.phone_no == userdata.phone_no)
        ).first()
        if phone_no:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="phone number already exists",
            )
        teacher = Teacher(user_id=current_user.id, **userdata.model_dump())
        try:
            db_session.add(teacher)
            db_session.commit()
            db_session.refresh(teacher)
            return teacher
        except SQLAlchemyError:
            db_session.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="An unexpected error has occurred",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"invalid credentials",
        )


@api_router.post(
    "/profile-pic/upload",
    status_code=status.HTTP_201_CREATED,
    response_model=GenericMessage,
)
def upload_profile_pic(
    file: UploadFile,
    db_session: SessionDep,
    current_user: TeacherDep,
):
    """
    Upload profile pic.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    check_valid_file(file, "image")
    unique_id = uuid.uuid4().hex[:8]
    s3_profile_pic_key = f"profile_pic/{unique_id}_{file.filename}"
    public_url = f"https://{settings.CLOUDFRONT_DOMAIN_NAME}/{s3_profile_pic_key}"
    upload_response = upload_to_s3(file, s3_profile_pic_key)
    try:
        teacher.profile_pic = public_url
        db_session.add(teacher)
        db_session.commit()
    except SQLAlchemyError:
        db_session.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error has occurred",
        )
    return upload_response


@api_router.get("/me", response_model=TeacherResponse)
def get_self(db_session: SessionDep, current_user: TeacherDep):
    """
    Get own teacher details.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    return teacher


@api_router.patch("/me", response_model=TeacherResponse)
def update_self(
    userdata: TeacherUpdate, db_session: SessionDep, current_user: TeacherDep
):
    """
    Update self teacher details.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    if userdata.phone_no:
        phone_no = db_session.exec(
            select(Teacher).where(Teacher.phone_no == userdata.phone_no)
        ).first()
        if phone_no:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="phone number already exists",
            )
    teacher.sqlmodel_update(userdata.model_dump(exclude_unset=True))
    try:
        db_session.add(teacher)
        db_session.commit()
        db_session.refresh(teacher)
        return teacher
    except SQLAlchemyError:
        db_session.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error has occurred",
        )


@api_router.get("/me/courses", response_model=list[CourseResponse])
def get_self_course(db_session: SessionDep, current_user: TeacherDep):
    """
    Get all own course details.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    course = db_session.exec(
        select(Course).where(Course.teacher_id == current_user.teacher.phone_no)
    ).all()
    return course


@api_router.get("/{id}/courses", response_model=list[CoursePublicResponse])
def get_teacher_course(id: uuid.UUID, db_session: SessionDep, current_user: LoginDep):
    """
    Get all courses added by specific teachers by ID.
    """
    teacher = db_session.exec(select(Teacher).where(Teacher.user_id == id)).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    course = db_session.exec(
        select(Course).where(Course.teacher_id == teacher.phone_no)
    ).all()
    return course


@api_router.patch("/me/courses/{id}", response_model=CourseResponse)
def update_self_course(
    id: uuid.UUID,
    coursedata: CourseUpdate,
    db_session: SessionDep,
    current_user: TeacherDep,
):
    """
    Update own course details added by course ID.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    course = db_session.exec(
        select(Course)
        .where(Course.teacher_id == current_user.teacher.phone_no)
        .where(Course.id == id)
    ).first()
    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"course not found"
        )
    course.sqlmodel_update(coursedata.model_dump(exclude_unset=True))
    try:
        db_session.add(course)
        db_session.commit()
        db_session.refresh(course)
        return course
    except SQLAlchemyError:
        db_session.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error has occurred",
        )


@api_router.delete("/me/courses/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_self_course(id: uuid.UUID, db_session: SessionDep, current_user: TeacherDep):
    """
    Delete own course by ID.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    course = db_session.exec(
        select(Course)
        .where(Course.teacher_id == current_user.teacher.phone_no)
        .where(Course.id == id)
    ).first()
    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"course not found"
        )
    enrollment = db_session.exec(
        select(Enrollment).where(Enrollment.course_id == id)
    ).first()
    if enrollment:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="course has enrollment",
        )
    try:
        db_session.delete(course)
        db_session.commit()
    except SQLAlchemyError:
        db_session.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error has occurred",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@api_router.get("/me/revenue", response_model=TeacherRevenueResponse)
def get_revenue(
    db_session: SessionDep,
    current_user: TeacherDep,
    course_id: uuid.UUID | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    offset: int | None = None,
    limit: int = 50,
):
    """
    Get own revenue details.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    course = db_session.exec(
        select(Course)
        .where(Course.teacher_id == current_user.teacher.phone_no)
        .where(Course.course_paid == True)
    ).all()
    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"course not found"
        )
    course_filter = [
        TeacherRevenueCourseFilter(id=course.id, course_name=course.course_name)
        for course in course
    ]
    statement = (
        select(Purchase, Course.course_name)
        .join(Course)
        .order_by(col(Purchase.id).desc())
        .where(
            Purchase.status == "paid",
            Course.teacher_id == teacher.phone_no,
        )
    )
    if course_id:
        statement = statement.where(Course.id == course_id)
    if from_date and to_date:
        ist = ZoneInfo("Asia/Kolkata")
        converted_from_date = datetime.combine(
            from_date, time.min, tzinfo=ist
        ).astimezone(timezone.utc)
        converted_to_date = datetime.combine(
            to_date + timedelta(days=1), time.min, tzinfo=ist
        ).astimezone(timezone.utc)
        statement = statement.where(
            Purchase.created_at >= converted_from_date,
            Purchase.created_at <= converted_to_date,
        )
    if offset:
        statement = statement.offset(offset)
    if limit:
        statement = statement.limit(limit)
    course_sale = db_session.exec(statement).all()
    course_sale_list = []
    for purchase, course_name in course_sale:
        course_sale_dict = purchase.model_dump()
        course_sale_dict["course_name"] = course_name
        course_sale_list.append(course_sale_dict)
    return TeacherRevenueResponse(
        course_filter=course_filter, course_sale=course_sale_list
    )


@api_router.get("/me/revenue-export")
def export_revenue(
    current_user: TeacherDep,
    db_session: SessionDep,
    course_id: uuid.UUID | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
):
    """
    Get excel sheet for own revenue data.
    """
    teacher = db_session.exec(
        select(Teacher).where(Teacher.user_id == current_user.id)
    ).first()
    if not teacher:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"teacher id not found"
        )
    course = db_session.exec(
        select(Course)
        .where(Course.teacher_id == current_user.teacher.phone_no)
        .where(Course.course_paid == True)
    ).all()
    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"course not found"
        )
    statement = (
        select(Purchase, Course.course_name)
        .join(Course)
        .order_by(col(Purchase.id).desc())
        .where(
            Purchase.status == "paid",
            Course.teacher_id == teacher.phone_no,
        )
    )
    if course_id:
        statement = statement.where(Course.id == course_id)
    if from_date and to_date:
        ist = ZoneInfo("Asia/Kolkata")
        converted_from_date = datetime.combine(
            from_date, time.min, tzinfo=ist
        ).astimezone(timezone.utc)
        converted_to_date = datetime.combine(
            to_date + timedelta(days=1), time.min, tzinfo=ist
        ).astimezone(timezone.utc)
        statement = statement.where(
            Purchase.created_at >= converted_from_date,
            Purchase.created_at <= converted_to_date,
        )
    course_sale = db_session.exec(statement).all()
    course_sale_list = []
    for purchase, course_name in course_sale:
        course_sale_dict = purchase.model_dump(
            include={"amount", "currency", "status", "created_at", "course_id"}
        )
        course_sale_dict["course_name"] = course_name
        course_sale_list.append(course_sale_dict)
    dataframe = pandas.DataFrame(course_sale_list)
    for column in dataframe.columns:
        if (
            pandas.api.types.is_datetime64_any_dtype(dataframe[column])
            or dataframe[column].dtype == "object"
        ):
            try:
                dataframe[column] = pandas.to_datetime(
                    dataframe[column]
                ).dt.tz_localize(None)
            except (AttributeError, ValueError, TypeError):
                pass
    buffer = io.BytesIO()
    with pandas.ExcelWriter(buffer, engine="openpyxl") as writer:
        dataframe.to_excel(writer, index=False, sheet_name="Revenue")
    buffer.seek(0)
    headers = {"Content-Disposition": 'attachment; filename="revenue_report.xlsx"'}
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers,
    )
