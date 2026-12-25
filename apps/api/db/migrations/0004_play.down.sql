DROP PROCEDURE
  dbo.usp_Play_RequireOpenChapter,
  dbo.usp_Play_ListChapters,
  dbo.usp_Play_ListProgress,
  dbo.usp_Play_GetChapter,
  dbo.usp_Play_Start,
  dbo.usp_Play_Continue,
  dbo.usp_Play_Restart,
  dbo.usp_Play_GetScene,
  dbo.usp_Play_ReachChoicePoint,
  dbo.usp_Play_Answer,
  dbo.usp_Play_Retry,
  dbo.usp_Play_GetSummary
;
DROP FUNCTION dbo.fn_SceneJson, dbo.fn_PreloadJson, dbo.fn_EndingJson, dbo.fn_SourcesJson;
GO
