-- ==========================================================
-- 00024_editorial_functions.sql: Editorial Notifications & Workflow Triggers
-- ==========================================================

-- 1. Helper function for creating internal newsroom notifications
CREATE OR REPLACE FUNCTION public.create_internal_notification(
  p_user_id UUID,
  p_type TEXT,
  p_title_kn TEXT,
  p_title_en TEXT,
  p_body_kn TEXT,
  p_body_en TEXT,
  p_data JSONB DEFAULT '{}'::jsonb
) RETURNS UUID AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.notifications (
    user_id,
    type,
    channel,
    title_kn,
    title_en,
    body_kn,
    body_en,
    data,
    is_read,
    created_at
  ) VALUES (
    p_user_id,
    p_type,
    'staff',
    p_title_kn,
    p_title_en,
    p_body_kn,
    p_body_en,
    p_data,
    false,
    now()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Trigger function to automatically notify reporters on article workflow transitions
CREATE OR REPLACE FUNCTION public.handle_article_status_notification()
RETURNS TRIGGER AS $$
DECLARE
  v_title_kn TEXT;
  v_title_en TEXT;
  v_body_kn TEXT;
  v_body_en TEXT;
  v_type TEXT;
BEGIN
  -- Only fire when status actually changes and author is defined
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.author_id IS NOT NULL THEN
    
    IF NEW.status = 'changes_requested' THEN
      v_type := 'changes_requested';
      v_title_kn := 'ಲೇಖನದಲ್ಲಿ ಬದಲಾವಣೆಗಳನ್ನು ಕೋರಲಾಗಿದೆ';
      v_title_en := 'Changes Requested on Article';
      v_body_kn := format('ನಿಮ್ಮ "%s" ಲೇಖನವನ್ನು ಪರಿಶೀಲಿಸಲಾಗಿದ್ದು, ಬದಲಾವಣೆಗಳನ್ನು ಸೂಚಿಸಲಾಗಿದೆ.', NEW.title);
      v_body_en := format('Changes have been requested on your article "%s".', NEW.title);

    ELSIF NEW.status = 'approved' THEN
      v_type := 'article_approved';
      v_title_kn := 'ಲೇಖನ ಅನುಮೋದಿಸಲಾಗಿದೆ';
      v_title_en := 'Article Approved';
      v_body_kn := format('ನಿಮ್ಮ "%s" ಲೇಖನವನ್ನು ಸಂಪಾದಕೀಯ ಮಂಡಳಿಯು ಅನುಮೋದಿಸಿದೆ.', NEW.title);
      v_body_en := format('Your article "%s" has been approved.', NEW.title);

    ELSIF NEW.status = 'published' THEN
      v_type := 'article_published';
      v_title_kn := 'ಲೇಖನ ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟವಾಗಿದೆ';
      v_title_en := 'Article Published';
      v_body_kn := format('ನಿಮ್ಮ "%s" ಲೇಖನವು ಸಾರ್ವಜನಿಕವಾಗಿ ಪ್ರಕಟಗೊಂಡಿದೆ.', NEW.title);
      v_body_en := format('Your article "%s" has been published.', NEW.title);

    ELSIF NEW.status = 'rejected' THEN
      v_type := 'article_rejected';
      v_title_kn := 'ಲೇಖನ ತಿರಸ್ಕರಿಸಲಾಗಿದೆ';
      v_title_en := 'Article Rejected';
      v_body_kn := format('ನಿಮ್ಮ "%s" ಲೇಖನವನ್ನು ತಿರಸ್ಕರಿಸಲಾಗಿದೆ.', NEW.title);
      v_body_en := format('Your article "%s" was rejected.', NEW.title);

    ELSIF NEW.status = 'scheduled' THEN
      v_type := 'article_scheduled';
      v_title_kn := 'ಲೇಖನ ಪ್ರಕಟಣೆಗೆ ವೇಳಾಪಟ್ಟಿ ನಿಗದಿಯಾಗಿದೆ';
      v_title_en := 'Article Scheduled for Publication';
      v_body_kn := format('ನಿಮ್ಮ "%s" ಲೇಖನವನ್ನು ಪ್ರಕಟಿಸಲು ಸಮಯ ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.', NEW.title);
      v_body_en := format('Your article "%s" is scheduled for publication.', NEW.title);

    END IF;

    -- If a notification was configured, insert it
    IF v_type IS NOT NULL THEN
      PERFORM public.create_internal_notification(
        NEW.author_id,
        v_type,
        v_title_kn,
        v_title_en,
        v_body_kn,
        v_body_en,
        jsonb_build_object(
          'article_id', NEW.id,
          'status', NEW.status,
          'slug', NEW.slug
        )
      );
    END IF;

  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_article_status_changed_notify
  AFTER UPDATE OF status ON public.articles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_article_status_notification();

-- 3. Trigger function to notify reporter when assigned a new story
CREATE OR REPLACE FUNCTION public.handle_assignment_notification()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.assigned_to IS NOT NULL THEN
    PERFORM public.create_internal_notification(
      NEW.assigned_to,
      'assignment_created',
      'ಹೊಸ ಸುದ್ದಿ ನಿಯೋಜನೆ ನೀಡಲಾಗಿದೆ',
      'New Assignment Assigned',
      format('ನಿಮಗೆ ಹೊಸ ಸುದ್ದಿ ನಿಯೋಜನೆ "%s" ನೀಡಲಾಗಿದೆ.', NEW.title),
      format('You have been assigned to cover "%s".', NEW.title),
      jsonb_build_object(
        'assignment_id', NEW.id,
        'priority', NEW.priority,
        'deadline', NEW.deadline
      )
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_assignment_created_notify
  AFTER INSERT ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_assignment_notification();
