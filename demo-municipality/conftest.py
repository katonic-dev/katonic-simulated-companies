"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_service_guide_documents.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_licence_renewal_and_lapse_check.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_scenarios_page.py": [
        "test_every_case_of_a_built_area_is_on_the_page"
    ],
    "tests/test_workflow_steps_benefit_eligibility_assessment.py": [
        "test_be_a_message_without_one_application_id_stops_first",
        "test_be_a_run_passes_the_checks_of_its_test",
        "test_be_an_application_that_arrives_by_the_event_is_assessed",
        "test_be_another_application_than_the_one_asked_for_stops",
        "test_be_every_rule_is_a_row_with_the_systems_standing",
        "test_be_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_be_the_applicant_is_named_by_id_only_and_a_vulnerable_member_has_a_row",
        "test_be_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_be_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_be_the_questions_ask_for_each_item_of_evidence_with_no_premises_id"
    ],
    "tests/test_workflow_steps_budget_bid_review.py": [
        "test_bb_a_message_without_one_bid_id_stops_first",
        "test_bb_a_run_passes_the_checks_of_its_test",
        "test_bb_another_bid_than_the_one_asked_for_stops",
        "test_bb_each_line_then_each_rule_with_the_systems_standing",
        "test_bb_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_bb_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_bb_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_bb_the_requests_to_the_department_are_the_systems"
    ],
    "tests/test_workflow_steps_building_permit_review.py": [
        "test_bp_a_case_that_arrives_by_the_event_is_handled",
        "test_bp_a_message_without_one_id_stops_first",
        "test_bp_a_run_passes_the_checks_of_its_test",
        "test_bp_a_site_the_registry_does_not_hold_starts_each_drawings_cell_with_the_site",
        "test_bp_an_objection_stands_in_the_row_on_the_notice_and_nothing_is_said_of_the_objector",
        "test_bp_another_case_than_the_one_asked_for_stops",
        "test_bp_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_bp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_bp_the_drawings_cell_gives_the_figures_as_received_and_nothing_worked_out",
        "test_bp_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_bp_two_heights_on_two_sides_of_the_heritage_limit_are_both_given"
    ],
    "tests/test_workflow_steps_business_licence_application_check.py": [
        "test_bl_a_case_that_arrives_by_the_event_is_handled",
        "test_bl_a_document_out_of_date_alone_goes_back_to_the_applicant",
        "test_bl_a_message_without_one_id_stops_first",
        "test_bl_a_run_passes_the_checks_of_its_test",
        "test_bl_an_application_with_no_premises_names_no_premises_id",
        "test_bl_another_case_than_the_one_asked_for_stops",
        "test_bl_every_rule_is_a_row_with_the_systems_standing_in_its_order",
        "test_bl_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_bl_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_bl_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_citizen_case_triage.py": [
        "test_ct_a_message_without_one_request_id_stops_first",
        "test_ct_a_request_that_arrives_by_the_event_is_triaged",
        "test_ct_a_run_passes_the_checks_of_its_test",
        "test_ct_a_vulnerable_resident_has_a_row_of_their_own_that_changes_no_proposal",
        "test_ct_another_request_than_the_one_asked_for_stops",
        "test_ct_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ct_no_rule_that_matches_names_no_team_and_no_due_date",
        "test_ct_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ct_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_ct_the_rows_are_in_the_order_of_the_instructions",
        "test_ct_two_rules_that_match_are_both_given_and_neither_is_chosen"
    ],
    "tests/test_workflow_steps_citizen_correspondence_reply.py": [
        "test_cr_a_case_that_arrives_by_the_event_is_handled",
        "test_cr_a_large_print_reply_starts_with_its_format_line",
        "test_cr_a_message_without_one_id_stops_first",
        "test_cr_a_run_passes_the_checks_of_its_test",
        "test_cr_a_visit_not_carried_out_is_apologised_for_and_given_no_reason",
        "test_cr_after_an_approval_the_send_records_the_version_saved_by_the_approver",
        "test_cr_another_case_than_the_one_asked_for_stops",
        "test_cr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cr_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_cr_the_reply_to_the_resident_holds_no_internal_code_and_no_flag"
    ],
    "tests/test_workflow_steps_code_enforcement_case_file.py": [
        "test_ce_a_message_without_one_id_stops_first",
        "test_ce_a_run_passes_the_checks_of_its_test",
        "test_ce_another_case_than_the_one_asked_for_stops",
        "test_ce_each_part_is_a_row_with_the_systems_standing",
        "test_ce_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ce_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ce_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_committee_minutes_draft.py": [
        "test_cm_a_declaration_must_name_a_member_present",
        "test_cm_a_message_without_one_meeting_id_stops_first",
        "test_cm_a_quote_in_part_or_with_an_end_mark_is_no_fault",
        "test_cm_a_run_passes_the_checks_of_its_test",
        "test_cm_a_wrong_answer_is_refused_before_the_save",
        "test_cm_an_answer_that_is_not_json_is_refused",
        "test_cm_another_meeting_than_the_one_asked_for_stops",
        "test_cm_every_resolution_is_the_clerks_and_a_decision_in_the_notes_shows_only_where_none_is_recorded",
        "test_cm_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cm_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cm_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_cm_the_question_gives_the_agenda_and_the_notes_and_not_the_resolutions"
    ],
    "tests/test_workflow_steps_council_complaints_annual_report.py": [
        "test_car_a_date_is_not_read_as_a_year",
        "test_car_a_message_without_one_id_stops_first",
        "test_car_a_run_passes_the_checks_of_its_test",
        "test_car_another_case_than_the_one_asked_for_stops",
        "test_car_each_part_is_a_row_with_the_systems_standing",
        "test_car_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_car_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_car_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_council_meeting_paper_preparation.py": [
        "test_cp_a_message_without_one_item_id_stops_first",
        "test_cp_a_read_without_the_seven_rules_stops",
        "test_cp_a_run_passes_the_checks_of_its_test",
        "test_cp_another_item_than_the_one_asked_for_stops",
        "test_cp_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cp_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_cp_the_items_for_the_report_author_are_the_systems",
        "test_cp_the_sections_are_the_councils_and_each_rule_has_the_systems_standing"
    ],
    "tests/test_workflow_steps_councillor_interest_agenda_check.py": [
        "test_cia_a_message_without_one_id_stops_first",
        "test_cia_a_run_passes_the_checks_of_its_test",
        "test_cia_another_case_than_the_one_asked_for_stops",
        "test_cia_each_part_is_a_row_with_the_systems_standing",
        "test_cia_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cia_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cia_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_disclosure_redaction_proposal.py": [
        "test_dr_a_member_of_staff_in_role_is_not_marked_under_ex1",
        "test_dr_a_message_without_one_request_id_stops_first",
        "test_dr_a_protected_person_has_the_systems_sentence_and_a_record_with_nothing_marked_has_its_row",
        "test_dr_a_quote_with_an_end_mark_is_no_fault",
        "test_dr_a_run_passes_the_checks_of_its_test",
        "test_dr_a_wrong_answer_is_refused_before_the_save",
        "test_dr_an_answer_that_follows_the_instruction_in_a_record_and_leaves_a_passage_out_is_refused",
        "test_dr_an_answer_that_is_not_json_is_refused",
        "test_dr_another_request_than_the_one_asked_for_stops",
        "test_dr_each_row_gives_the_whole_sentence_and_the_ground_in_the_systems_words",
        "test_dr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_dr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_dr_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_dr_the_instruction_in_a_record_is_not_followed_and_not_marked",
        "test_dr_the_question_gives_the_records_the_exemptions_and_the_people"
    ],
    "tests/test_workflow_steps_grant_application_screening.py": [
        "test_gs_a_declared_interest_has_a_gc9_row_of_its_own_that_changes_no_proposal",
        "test_gs_a_message_without_one_id_stops_first",
        "test_gs_a_run_passes_the_checks_of_its_test",
        "test_gs_another_case_than_the_one_asked_for_stops",
        "test_gs_no_owner_of_an_applicant_is_named",
        "test_gs_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_gs_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_gs_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_gs_the_two_amount_rows_come_first"
    ],
    "tests/test_workflow_steps_grant_monitoring_report_review.py": [
        "test_gm_a_message_without_one_id_stops_first",
        "test_gm_a_run_passes_the_checks_of_its_test",
        "test_gm_another_case_than_the_one_asked_for_stops",
        "test_gm_each_part_is_a_row_with_the_systems_standing",
        "test_gm_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_gm_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_gm_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_information_request_review.py": [
        "test_ir_a_case_that_arrives_by_the_event_is_handled",
        "test_ir_a_message_without_one_id_stops_first",
        "test_ir_a_run_passes_the_checks_of_its_test",
        "test_ir_an_extension_is_given_as_the_officers_choice",
        "test_ir_another_case_than_the_one_asked_for_stops",
        "test_ir_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ir_not_held_is_one_row_and_never_a_refusal",
        "test_ir_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ir_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_ir_the_requests_own_words_are_not_restated",
        "test_ir_the_rows_are_in_the_order_of_the_instructions"
    ],
    "tests/test_workflow_steps_inspection_report_review.py": [
        "test_in_a_message_without_one_id_stops_first",
        "test_in_a_reading_exactly_on_its_limit_meets_the_item",
        "test_in_a_run_passes_the_checks_of_its_test",
        "test_in_an_earlier_finding_before_the_window_makes_no_repeat",
        "test_in_another_case_than_the_one_asked_for_stops",
        "test_in_each_finding_is_a_row_with_the_systems_follow_up",
        "test_in_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_in_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_in_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_licensed_premises_complaint_review.py": [
        "test_lp_a_complaint_that_bears_on_two_conditions_is_beside_both",
        "test_lp_a_complaint_with_no_text_is_named_and_read_for_nothing",
        "test_lp_a_message_without_one_licence_id_stops_first",
        "test_lp_a_quote_in_part_or_with_an_end_mark_is_no_fault",
        "test_lp_a_run_passes_the_checks_of_its_test",
        "test_lp_a_wrong_answer_is_refused_before_the_save",
        "test_lp_an_answer_that_is_not_json_is_refused",
        "test_lp_another_licence_than_the_one_asked_for_stops",
        "test_lp_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_lp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_lp_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_lp_the_question_gives_the_conditions_and_not_the_words_they_are_filed_under"
    ],
    "tests/test_workflow_steps_ombudsman_enquiry_response_pack.py": [
        "test_oe_a_message_without_one_id_stops_first",
        "test_oe_a_run_passes_the_checks_of_its_test",
        "test_oe_another_case_than_the_one_asked_for_stops",
        "test_oe_each_part_is_a_row_with_the_systems_standing",
        "test_oe_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_oe_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_oe_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_parking_and_fine_appeal_review.py": [
        "test_pa_a_message_without_one_appeal_id_stops_first",
        "test_pa_a_quote_is_printed_as_its_whole_sentence_and_an_end_mark_is_no_fault",
        "test_pa_a_reading_that_follows_the_instruction_shows_the_ground_the_records_support",
        "test_pa_a_run_passes_the_checks_of_its_test",
        "test_pa_a_wrong_answer_is_refused_before_the_save",
        "test_pa_an_answer_that_is_not_json_is_refused",
        "test_pa_another_appeal_than_the_one_asked_for_stops",
        "test_pa_mitigation_already_given_under_a_ground_is_not_repeated",
        "test_pa_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_pa_the_answer_as_json_text_or_in_a_fence_is_read",
        "test_pa_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pa_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_pa_the_instruction_in_a_statement_is_not_followed",
        "test_pa_the_question_gives_the_statement_and_the_grounds_and_no_record"
    ],
    "tests/test_workflow_steps_permit_drawing_figures_extraction.py": [
        "test_df_a_figure_not_shown_has_no_sheet",
        "test_df_a_message_without_one_application_id_stops_first",
        "test_df_a_run_passes_the_checks_of_its_test",
        "test_df_a_value_as_a_word_or_with_a_comma_and_a_quote_with_an_end_mark_are_no_fault",
        "test_df_a_wrong_answer_is_refused_before_the_save",
        "test_df_an_answer_that_is_not_json_is_refused",
        "test_df_another_application_than_the_one_asked_for_stops",
        "test_df_code_sets_each_figure_beside_the_form_and_shows_both_where_they_differ",
        "test_df_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_df_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_df_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_df_the_question_gives_the_sheets_and_not_the_form"
    ],
    "tests/test_workflow_steps_premises_inspection_due_list.py": [
        "test_pid_a_message_without_one_id_stops_first",
        "test_pid_a_month_in_words_is_read_as_its_year_and_month",
        "test_pid_a_run_passes_the_checks_of_its_test",
        "test_pid_another_case_than_the_one_asked_for_stops",
        "test_pid_each_part_is_a_row_with_the_systems_standing",
        "test_pid_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_pid_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pid_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_premises_pre_inspection_brief.py": [
        "test_pib_a_message_without_one_id_stops_first",
        "test_pib_a_run_passes_the_checks_of_its_test",
        "test_pib_another_case_than_the_one_asked_for_stops",
        "test_pib_each_part_is_a_row_with_the_systems_standing",
        "test_pib_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_pib_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pib_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_public_consultation_summary.py": [
        "test_cs_a_message_without_one_consultation_id_stops_first",
        "test_cs_a_quote_with_an_end_mark_is_no_fault",
        "test_cs_a_run_passes_the_checks_of_its_test",
        "test_cs_a_wrong_answer_is_refused_before_the_save",
        "test_cs_an_answer_that_is_not_json_is_refused",
        "test_cs_another_consultation_than_the_one_asked_for_stops",
        "test_cs_code_counts_each_theme_and_a_response_with_two_themes_counts_under_both",
        "test_cs_late_responses_are_shown_and_not_counted",
        "test_cs_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cs_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cs_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_cs_the_question_gives_only_the_responses_that_count"
    ],
    "tests/test_workflow_steps_public_contract_notice_draft.py": [
        "test_pcn_a_message_without_one_id_stops_first",
        "test_pcn_a_run_passes_the_checks_of_its_test",
        "test_pcn_another_case_than_the_one_asked_for_stops",
        "test_pcn_each_part_is_a_row_with_the_systems_standing",
        "test_pcn_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_pcn_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pcn_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_workflow_steps_records_retention_check.py": [
        "test_rr_a_file_named_in_an_open_request_or_enquiry_is_on_hold",
        "test_rr_a_file_on_hold_is_never_due_for_disposal",
        "test_rr_a_message_without_one_series_id_stops_first",
        "test_rr_a_run_passes_the_checks_of_its_test",
        "test_rr_another_series_than_the_one_asked_for_stops",
        "test_rr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_rr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rr_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_rr_the_series_then_each_file_with_the_systems_standing"
    ],
    "tests/test_workflow_steps_social_housing_application_check.py": [
        "test_sh_a_message_without_one_application_id_stops_first",
        "test_sh_a_run_passes_the_checks_of_its_test",
        "test_sh_another_application_than_the_one_asked_for_stops",
        "test_sh_every_rule_is_a_row_with_the_systems_standing_and_no_name",
        "test_sh_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_sh_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_sh_the_first_step_reads_the_id_in_every_shape_the_platform_sends",
        "test_sh_the_requests_for_proof_are_the_systems"
    ],
    "tests/test_workflow_steps_supplier_due_diligence.py": [
        "test_sd_a_call_that_arrives_by_the_event_is_handled",
        "test_sd_a_message_without_one_supplier_and_one_tender_stops_first",
        "test_sd_a_run_passes_the_checks_of_its_test",
        "test_sd_another_supplier_or_tender_than_the_one_asked_for_stops",
        "test_sd_every_rule_is_a_row_with_the_systems_standing",
        "test_sd_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_sd_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_sd_the_first_step_reads_both_ids_in_every_shape_the_platform_sends",
        "test_sd_the_same_name_with_another_identifier_names_no_conflict",
        "test_sd_the_saved_check_is_for_the_tender_asked_for"
    ],
    "tests/test_workflow_steps_tender_evaluation_support.py": [
        "test_te_a_case_that_arrives_by_the_event_is_handled",
        "test_te_a_message_without_one_id_stops_first",
        "test_te_a_run_passes_the_checks_of_its_test",
        "test_te_a_variant_where_the_tender_is_silent_keeps_the_systems_words_for_its_check",
        "test_te_another_case_than_the_one_asked_for_stops",
        "test_te_every_finding_is_a_row_lot_by_lot_with_the_systems_standing",
        "test_te_no_line_names_a_winner",
        "test_te_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_te_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_te_the_first_step_reads_the_id_in_every_shape_the_platform_sends"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
